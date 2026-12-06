/**
 * presentacion/clientes.ts — Cartera del instructor: adherencia (RS-05), asignaciones
 * con fechas (RS-03, CU-04) e invitaciones de 72 h (RS-03, CU-03), en una sola lista.
 * Cada cliente es una tarjeta con su adherencia y su programa actual; asignar se hace
 * desde la tarjeta con duraciones predefinidas. La usan el entrenador (rutinas) y el
 * nutriólogo (planes).
 */
import {
  adherenciaCartera, crearAsignacion, crearInvitacion, eliminarAsignacion, eliminarInvitacion,
  fechaServidor, listarAsignaciones, listarClientes, listarInvitaciones, listarPlanes, listarRutinas,
  reemitirInvitacion, type AsignacionDetalle, type ClienteCartera, type Invitacion,
} from "@/datos/repositorios";
import { textoAdherencia, type AdherenciaDesglosada, type Ventana } from "@/negocio/adherencia";
import { estaVigente, validarAsignacion } from "@/negocio/asignaciones";
import type { Asignacion, Perfil } from "@/tipos";
import {
  $, avisar, cargando, confirmar, copiar, esc, fechaCorta, hoja, icono, iniciales, irA, mostrarErrores,
  sumarDias, type OpcionesVista,
} from "./ui";

let ventana: Ventana = 7;

interface Datos {
  clientes: ClienteCartera[]; asignaciones: AsignacionDetalle[]; invitaciones: Invitacion[];
  programas: { id: number; nombre: string }[]; hoy: string; adherencia: AdherenciaDesglosada[];
}

const DURACIONES = [{ semanas: 4, texto: "4 semanas" }, { semanas: 8, texto: "8 semanas" }, { semanas: 12, texto: "12 semanas" }];

export async function vistaClientes(cont: HTMLElement, perfil: Perfil, op?: OpcionesVista) {
  cargando(cont, 4);
  const esEntrenador = perfil.rol === "ENTRENADOR";
  try {
    const [clientes, asignaciones, invitaciones, programas, hoy, adherencia] = await Promise.all([
      listarClientes(), listarAsignaciones(perfil.id), listarInvitaciones(),
      esEntrenador ? listarRutinas() : listarPlanes(), fechaServidor(), adherenciaCartera(ventana).catch(() => []),
    ]);
    pintar(cont, perfil, { clientes, asignaciones, invitaciones, programas, hoy, adherencia }, op);
  } catch (e) { cont.innerHTML = `<div class="tarjeta error caja">${esc((e as Error).message)}</div>`; }
}

type Area = { programados: number; completados: number; adherencia: number | null };
const nivel = (a: number | null) => (a === null ? "nd" : a < 50 ? "baja" : a < 80 ? "media" : "alta");

function pintar(cont: HTMLElement, perfil: Perfil, d: Datos, op?: OpcionesVista) {
  const esEntrenador = perfil.rol === "ENTRENADOR";
  const tipoProg = esEntrenador ? "rutina" : "plan";
  const propia: "entrenamiento" | "alimentacion" = esEntrenador ? "entrenamiento" : "alimentacion";
  const otra = propia === "entrenamiento" ? "alimentacion" : "entrenamiento";
  const conDesglose = d.adherencia.some(c => c.entrenamiento.programados + c.alimentacion.programados > 0);
  const porCliente = new Map(d.adherencia.map(a => [a.cliente_id, a]));
  // Métrica que el instructor puede corregir: su área; sin desglose, el total de RS-05.
  const metrica = (id: string): Area => {
    const a = porCliente.get(id);
    if (!a) return { programados: 0, completados: 0, adherencia: null };
    return conDesglose ? a[propia] : a;
  };
  const lista = [...d.clientes].sort((x, y) => {
    const a = metrica(x.usuario_id).adherencia, b = metrica(y.usuario_id).adherencia;
    if (a === null && b === null) return x.nombre.localeCompare(y.nombre);
    if (a === null) return 1; if (b === null) return -1;
    return a - b || x.nombre.localeCompare(y.nombre);
  });
  const enRiesgo = lista.filter(c => (metrica(c.usuario_id).adherencia ?? 100) < 50).length;
  const pendientes = d.invitaciones.filter(i => !i.usada_en);

  cont.innerHTML = `
    <div class="cabecera-vista">
      <div><div class="eyebrow">Tu cartera</div><h1>Clientes</h1></div>
      <button class="btn" id="invitar">${icono("mas")}Invitar cliente</button>
    </div>
    ${d.clientes.length ? `
    <div class="stats">
      <div class="stat"><b>${d.clientes.length}</b><span>clientes</span></div>
      <div class="stat ${enRiesgo ? "riesgo" : ""}"><b>${enRiesgo}</b><span>en riesgo</span></div>
      <div class="stat"><b>${pendientes.length}</b><span>invitaciones</span></div>
    </div>` : ""}
    ${op?.programa ? `<div class="banner-asignar" id="banner">${icono("calendario")}<span>Elige a quién asignar «${esc(op.programa.nombre)}»</span><button class="enlace" id="cancelar-banner">Cancelar</button></div>` : ""}
    ${d.clientes.length ? `
    <div class="fila-titulo" style="margin-bottom:10px">
      <span class="sub">Ordenados de menor a mayor cumplimiento ${esEntrenador ? "del entrenamiento" : "de la alimentación"}</span>
      <div class="segmentado" role="group" aria-label="Ventana de adherencia">
        <button data-v="7" class="${ventana === 7 ? "activa" : ""}">7 días</button>
        <button data-v="30" class="${ventana === 30 ? "activa" : ""}">30 días</button>
      </div>
    </div>` : ""}
    <div id="lista">${lista.length ? lista.map(c => tarjetaCliente(c, d, metrica(c.usuario_id), porCliente.get(c.usuario_id), conDesglose, propia, otra, esEntrenador)).join("")
      : `<div class="tarjeta vacio">${icono("clientes")}<b>Aún no tienes clientes.</b><br>Invita al primero: le llega un enlace y activa su cuenta en un minuto.
         <div class="acciones" style="justify-content:center"><button class="btn" id="invitar-vacio">${icono("mas")}Invitar cliente</button></div></div>`}</div>
    <section id="invitaciones"></section>`;

  const abrirInvitar = () => hojaInvitar(perfil, async () => { d.invitaciones = await listarInvitaciones(); pintar(cont, perfil, d, op); });
  $(cont, "#invitar").addEventListener("click", abrirInvitar);
  cont.querySelector("#invitar-vacio")?.addEventListener("click", abrirInvitar);
  cont.querySelector("#cancelar-banner")?.addEventListener("click", () => pintar(cont, perfil, d));

  cont.querySelectorAll<HTMLButtonElement>(".segmentado button").forEach(b => b.addEventListener("click", async () => {
    ventana = Number(b.dataset.v) as Ventana;
    cont.querySelectorAll(".segmentado button").forEach(x => x.classList.toggle("activa", x === b));
    try { d.adherencia = await adherenciaCartera(ventana); pintar(cont, perfil, d, op); }
    catch (e) { avisar((e as Error).message, "error"); }
  }));

  const prepararPanel = (panel: HTMLElement, card: HTMLElement, clienteId: string) => {
    const delCliente = d.asignaciones.filter(a => a.cliente_id === clienteId);
    const mias = delCliente.filter(a => a.propia && (esEntrenador ? a.rutina_id : a.plan_id));
    // Programa sugerido: el que se eligió en Rutinas/Planes, o el último asignado a este cliente.
    const ultimo = [...mias].sort((a, b) => b.fecha_inicio.localeCompare(a.fecha_inicio))[0];
    const sugerido = op?.programa?.id ?? (ultimo ? (esEntrenador ? ultimo.rutina_id : ultimo.plan_id) : null) ?? d.programas[0].id;
    // Inicio sugerido: hoy, o el día siguiente al fin del programa vigente/próximo (evita el solape de RS-03).
    const finUltimo = mias.map(a => a.fecha_fin).filter(f => f >= d.hoy).sort().pop();
    const inicio = finUltimo ? sumarDias(finUltimo, 1) : d.hoy;
    panel.innerHTML = `
      <div class="eyebrow">${esEntrenador ? "Rutina" : "Plan"}</div>
      <div class="pills" role="radiogroup">${d.programas.map(p => `
        <label class="pill"><input type="radio" name="prog-${clienteId}" value="${p.id}" ${p.id === sugerido ? "checked" : ""}/><span>${esc(p.nombre)}</span></label>`).join("")}</div>
      <div class="eyebrow" style="margin-top:10px">Duración</div>
      <div class="pills" role="radiogroup">${DURACIONES.map((x, i) => `
        <label class="pill"><input type="radio" name="dur-${clienteId}" value="${x.semanas}" ${i === 0 ? "checked" : ""}/><span>${x.texto}</span></label>`).join("")}
        <label class="pill"><input type="radio" name="dur-${clienteId}" value="otra"/><span>Elegir fechas</span></label></div>
      <div class="asig-fechas" hidden>
        <div><label>Inicio</label><input type="date" data-inicio value="${inicio}"/></div>
        <div><label>Fin</label><input type="date" data-fin value="${sumarDias(inicio, 27)}"/></div>
      </div>
      <p class="resumen-asig" data-resumen></p>
      <div class="error" data-err hidden></div>
      <div class="acciones"><button class="btn" data-guardar>${icono("check")}Asignar</button><button class="btn fantasma" data-cerrar>Cancelar</button></div>`;
    const fechas = $(panel, ".asig-fechas");
    const iIni = $<HTMLInputElement>(panel, "[data-inicio]"), iFin = $<HTMLInputElement>(panel, "[data-fin]");
    const duracion = () => panel.querySelector<HTMLInputElement>(`[name="dur-${clienteId}"]:checked`)!.value;
    const periodo = () => {
      const dur = duracion();
      return dur === "otra" ? { ini: iIni.value, fin: iFin.value } : { ini: inicio, fin: sumarDias(inicio, Number(dur) * 7 - 1) };
    };
    const resumen = () => {
      fechas.hidden = duracion() !== "otra";
      const p = periodo();
      $(panel, "[data-resumen]").innerHTML = p.ini && p.fin
        ? `Del <b>${fechaCorta(p.ini)}</b> al <b>${fechaCorta(p.fin)}</b>${finUltimo && duracion() !== "otra" ? " · empieza al terminar el programa actual" : ""}` : "";
    };
    panel.addEventListener("change", resumen);
    panel.addEventListener("input", resumen);
    resumen();
    $(panel, "[data-cerrar]").addEventListener("click", () => { panel.hidden = true; });
    $(panel, "[data-guardar]").addEventListener("click", async () => {
      const prog = Number(panel.querySelector<HTMLInputElement>(`[name="prog-${clienteId}"]:checked`)!.value);
      const p = periodo();
      const nueva: Asignacion = {
        cliente_id: clienteId, asignado_por: perfil.id,
        rutina_id: esEntrenador ? prog : null, plan_id: esEntrenador ? null : prog,
        fecha_inicio: p.ini, fecha_fin: p.fin,
      };
      const err = $(panel, "[data-err]");
      const res = validarAsignacion(nueva, delCliente);
      if (!res.ok) { mostrarErrores(err, res.errores); return; }
      mostrarErrores(err, []);
      const btn = $<HTMLButtonElement>(panel, "[data-guardar]"); btn.disabled = true;
      try {
        await crearAsignacion(nueva);
        avisar(`Asignado a ${card.dataset.nombre}.`);
        d.asignaciones = await listarAsignaciones(perfil.id);
        pintar(cont, perfil, d);
      } catch (e) { mostrarErrores(err, [(e as Error).message]); btn.disabled = false; }
    });
  };

  // ---- Asignación rápida desde la tarjeta
  cont.querySelectorAll<HTMLElement>(".cliente").forEach(card => {
    const id = card.dataset.cliente!;
    const panel = card.querySelector<HTMLElement>(".asig-rapida")!;
    card.querySelector("[data-abrir-asig]")?.addEventListener("click", () => {
      if (d.programas.length === 0) {
        avisar(`Primero crea ${esEntrenador ? "una rutina" : "un plan"}.`, "error", { texto: `Crear ${tipoProg}`, alPulsar: () => irA("programas") });
        return;
      }
      cont.querySelectorAll<HTMLElement>(".asig-rapida").forEach(p => { if (p !== panel) p.hidden = true; });
      panel.hidden = !panel.hidden;
      if (!panel.hidden) { prepararPanel(panel, card, id); panel.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
    });
  });

  // Con un programa elegido desde Rutinas/Planes, se abre la asignación del primer cliente sin programa vigente.
  if (op?.programa) {
    const sinPrograma = lista.find(c => !d.asignaciones.some(a => a.cliente_id === c.usuario_id && a.propia && estaVigente(a, d.hoy)));
    if (sinPrograma) cont.querySelector<HTMLButtonElement>(`.cliente[data-cliente="${sinPrograma.usuario_id}"] [data-abrir-asig]`)?.click();
  }

  cont.querySelectorAll<HTMLButtonElement>("[data-quitar-asig]").forEach(b => b.addEventListener("click", async () => {
    const ok = await confirmar(`¿Quitar la asignación '${b.dataset.nombre}'? Las marcas de cumplimiento ya registradas se conservan.`, "Quitar");
    if (!ok) return;
    try { await eliminarAsignacion(Number(b.dataset.quitarAsig)); avisar("Asignación eliminada."); d.asignaciones = await listarAsignaciones(perfil.id); pintar(cont, perfil, d); }
    catch (e) { avisar((e as Error).message, "error"); }
  }));

  pintarInvitaciones($(cont, "#invitaciones"), pendientes, async () => { d.invitaciones = await listarInvitaciones(); pintar(cont, perfil, d, op); });
}

function tarjetaCliente(c: ClienteCartera, d: Datos, m: Area, a: AdherenciaDesglosada | undefined, conDesglose: boolean,
  propia: "entrenamiento" | "alimentacion", otra: "entrenamiento" | "alimentacion", esEntrenador: boolean): string {
  const suyas = d.asignaciones.filter(x => x.cliente_id === c.usuario_id).sort((x, y) => y.fecha_inicio.localeCompare(x.fecha_inicio));
  const mias = suyas.filter(x => x.propia && (esEntrenador ? x.rutina_id : x.plan_id));
  const actual = mias.find(x => estaVigente(x, d.hoy)) ?? mias.find(x => x.fecha_inicio > d.hoy) ?? mias[0];
  const estado = (x: AsignacionDetalle) => (estaVigente(x, d.hoy) ? "vigente" : x.fecha_fin < d.hoy ? "terminada" : "próxima");
  const titulo = { entrenamiento: "Entrenamiento", alimentacion: "Alimentación" };
  const fila = (t: string, ar: Area, cls: string) => `<div class="area ${cls} nivel-${nivel(ar.adherencia)}">
      <div><span>${t}</span><b>${ar.programados ? textoAdherencia(ar.adherencia) : "—"}</b></div>
      <div class="barra"><span style="width:${ar.adherencia ?? 0}%"></span></div></div>`;
  const tieneVigente = actual !== undefined && estado(actual) === "vigente";
  return `
  <article class="tarjeta cliente nivel-${nivel(m.adherencia)}" data-cliente="${esc(c.usuario_id)}" data-nombre="${esc(c.nombre)}">
    <div class="cli-cab">
      <span class="avatar">${esc(iniciales(c.nombre))}</span>
      <div style="min-width:0"><div class="cli-nombre">${esc(c.nombre)}</div><span class="sub">${esc(c.correo)}</span></div>
      <div class="pct"><b>${m.adherencia === null ? "Sin datos" : Math.round(m.adherencia) + "%"}</b><small>${m.programados ? `${m.completados} de ${m.programados}` : `${ventana} días`}</small></div>
    </div>
    ${conDesglose && a ? `<div class="cli-areas">${fila(titulo[propia], a[propia], "propia")}${fila(titulo[otra], a[otra], "")}</div>`
      : `<div style="padding:0 16px 10px"><div class="barra"><span style="width:${m.adherencia ?? 0}%"></span></div></div>`}
    <div class="cli-prog">
      ${actual ? `<span class="etiqueta ${estado(actual) === "vigente" ? "ok" : estado(actual) === "terminada" ? "alerta" : "media"}">${estado(actual)}</span>
        <span>${esc(actual.nombre_programa)} · ${estado(actual) === "próxima" ? "desde " + fechaCorta(actual.fecha_inicio) : "hasta " + fechaCorta(actual.fecha_fin)}</span>`
        : `<span class="sub">Sin ${esEntrenador ? "rutina" : "plan"} asignado</span>`}
      <button class="btn chico ${tieneVigente ? "secundario" : ""}" data-abrir-asig>${icono("calendario")}${tieneVigente ? "Programar siguiente" : `Asignar ${esEntrenador ? "rutina" : "plan"}`}</button>
    </div>
    <div class="asig-rapida" hidden></div>
    ${suyas.length ? `<details class="cli-mas"><summary>Ver asignaciones (${suyas.length})</summary>
      <ul class="asig-lista">${suyas.map(x => `<li>
        <span class="etiqueta ${estado(x) === "vigente" ? "ok" : ""}">${estado(x)}</span>
        ${esc(x.nombre_programa)} · ${fechaCorta(x.fecha_inicio)} → ${fechaCorta(x.fecha_fin)}
        ${x.propia ? `<button class="enlace peligro-txt" data-quitar-asig="${x.id}" data-nombre="${esc(x.nombre_programa)}">Quitar</button>` : ""}
      </li>`).join("")}</ul></details>` : ""}
  </article>`;
}

// ---------- Invitaciones (RS-03, CU-03) ----------------------------------------
function enlaceActivacion(token: string): string {
  return `${location.origin}${location.pathname}#activar=${token}`;
}

function mensajeInvitacion(nombre: string, token: string): string {
  return `Hola ${nombre.split(" ")[0]}, te invito a Constancia FitPlan para que veas tu rutina y tu plan del día. Activa tu cuenta aquí (el enlace vence en 72 horas): ${enlaceActivacion(token)}`;
}

function botonesCompartir(inv: { nombre: string; token: string }, chico = true): string {
  const wa = `https://wa.me/?text=${encodeURIComponent(mensajeInvitacion(inv.nombre, inv.token))}`;
  const c = chico ? "chico" : "";
  return `<a class="btn whatsapp ${c}" href="${esc(wa)}" target="_blank" rel="noopener">${icono("mensaje")}WhatsApp</a>
    <button class="btn secundario ${c}" data-copiar="${esc(enlaceActivacion(inv.token))}">${icono("copiar")}Copiar enlace</button>
    ${"share" in navigator ? `<button class="btn secundario ${c}" data-compartir="${esc(inv.token)}" data-nombre="${esc(inv.nombre)}">${icono("compartir")}Compartir</button>` : ""}`;
}

function conectarCompartir(raiz: HTMLElement) {
  raiz.querySelectorAll<HTMLButtonElement>("[data-copiar]").forEach(b => b.addEventListener("click", async () => {
    const ok = await copiar(b.dataset.copiar!);
    avisar(ok ? "Enlace copiado." : "No se pudo copiar; selecciónalo manualmente.", ok ? "ok" : "error");
  }));
  raiz.querySelectorAll<HTMLButtonElement>("[data-compartir]").forEach(b => b.addEventListener("click", () => {
    void navigator.share?.({ title: "Constancia FitPlan", text: mensajeInvitacion(b.dataset.nombre!, b.dataset.compartir!) }).catch(() => {});
  }));
}

function hojaInvitar(perfil: Perfil, alCrear: () => Promise<void>) {
  const { cont, cerrar } = hoja("Invitar cliente", `
    <p class="sub">Le llegará un enlace para activar su cuenta. Vence en 72 horas.</p>
    <form id="f-inv" novalidate>
      <label for="i-nombre">Nombre</label><input id="i-nombre" maxlength="100" autocomplete="off" />
      <label for="i-correo">Correo</label><input id="i-correo" type="email" maxlength="120" autocomplete="off" inputmode="email" />
      <div class="error" id="e-inv" hidden></div>
      <button class="btn ancho" type="submit" style="margin-top:16px">Crear invitación</button>
    </form>`);
  $<HTMLInputElement>(cont, "#i-nombre").focus();
  $<HTMLFormElement>(cont, "#f-inv").addEventListener("submit", async ev => {
    ev.preventDefault();
    const nombre = $<HTMLInputElement>(cont, "#i-nombre").value.trim();
    const correo = $<HTMLInputElement>(cont, "#i-correo").value.trim();
    const errores: string[] = [];
    if (nombre.length < 2 || nombre.length > 100) errores.push("El nombre debe tener de 2 a 100 caracteres.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) errores.push("Capture un correo electrónico válido.");
    const err = $(cont, "#e-inv");
    mostrarErrores(err, errores);
    if (errores.length) return;
    const btn = (ev.target as HTMLFormElement).querySelector("button")!; btn.disabled = true;
    try {
      const inv = await crearInvitacion(perfil.id, nombre, correo);
      const copiado = await copiar(enlaceActivacion(inv.token));
      cont.innerHTML = `
        <div class="banner-completo" style="margin-top:0">${icono("check")}Invitación lista para ${esc(inv.nombre.split(" ")[0])}</div>
        <p class="sub" style="margin-top:12px">${copiado ? "El enlace ya está copiado. Envíalo por el medio que prefieras:" : "Envíale este enlace:"}</p>
        <div class="enlace-generado">${esc(enlaceActivacion(inv.token))}</div>
        <div class="acciones">${botonesCompartir(inv, false)}</div>
        <div class="acciones fin"><button class="btn fantasma" data-listo>Listo</button></div>`;
      conectarCompartir(cont);
      $(cont, "[data-listo]").addEventListener("click", cerrar);
      await alCrear();
    } catch (e) { mostrarErrores(err, [(e as Error).message]); btn.disabled = false; }
  });
}

function pintarInvitaciones(caja: HTMLElement, pendientes: Invitacion[], alCambiar: () => Promise<void>) {
  if (pendientes.length === 0) { caja.innerHTML = ""; return; }
  const ahora = Date.now();
  caja.innerHTML = `<h2 style="margin-top:26px">Invitaciones pendientes</h2><div class="tarjeta">` + pendientes.map(i => {
    const caducada = new Date(i.expira_en).getTime() < ahora;
    return `<div class="invitacion ${caducada ? "caducada" : ""}">
      <span class="avatar">${esc(iniciales(i.nombre))}</span>
      <div style="min-width:0"><b>${esc(i.nombre)}</b> <span class="sub">${esc(i.correo)}</span>
        <div class="sub">${caducada ? `<span class="etiqueta alerta">Caducada</span>` : "Vence " + new Date(i.expira_en).toLocaleString("es-MX", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</div></div>
      <div class="acciones">
        ${caducada ? `<button class="btn chico" data-reemitir="${i.id}">Reemitir código</button>` : botonesCompartir(i)}
        <button class="enlace peligro-txt" data-borrar="${i.id}" data-nombre="${esc(i.nombre)}">Cancelar</button>
      </div>
    </div>`;
  }).join("") + `</div>`;
  conectarCompartir(caja);
  caja.querySelectorAll<HTMLButtonElement>("[data-reemitir]").forEach(b => b.addEventListener("click", async () => {
    try { await reemitirInvitacion(Number(b.dataset.reemitir)); avisar("Nuevo código emitido (72 h)."); await alCambiar(); }
    catch (e) { avisar((e as Error).message, "error"); }
  }));
  caja.querySelectorAll<HTMLButtonElement>("[data-borrar]").forEach(b => b.addEventListener("click", async () => {
    if (!await confirmar(`¿Cancelar la invitación de '${b.dataset.nombre}'? El código dejará de funcionar.`, "Cancelar invitación")) return;
    try { await eliminarInvitacion(Number(b.dataset.borrar)); await alCambiar(); }
    catch (e) { avisar((e as Error).message, "error"); }
  }));
}
