/**
 * presentacion/hoy.ts — Vista Única del Día del cliente (RS-06, RS-14) y
 * registro de cumplimiento (RS-07). La fecha la define el servidor.
 * El progreso se muestra como un disco olímpico que se carga por segmentos:
 * azul por cada ejercicio y amarillo por cada comida completados.
 */
import { activarCodigo, cargarDia, clienteActivado, marcarCumplimiento, type DiaCliente } from "@/datos/repositorios";
import { aportePorcion, redondearTotales, sumarTotales } from "@/negocio/nutricion";
import { ETIQUETA_COMIDA } from "@/tipos";
import type { Perfil, Totales } from "@/tipos";
import { tokenDelEnlace } from "./login";
import { $, avisar, cargando, esc, formatoFecha, icono, mostrarErrores } from "./ui";

export async function vistaHoy(cont: HTMLElement, perfil: Perfil) {
  cargando(cont, 4);
  try {
    if (!(await clienteActivado(perfil.id))) return formularioCodigo(cont, perfil, true);
    pintar(cont, perfil, await cargarDia());
  } catch (e) { cont.innerHTML = `<div class="tarjeta error caja">${esc((e as Error).message)}</div>`; }
}

type Item = { tipo: "ej" | "com"; id: number; completado: boolean };

/** Disco con un segmento por elemento del día. */
function disco(items: Item[]): string {
  const r = 52, C = 2 * Math.PI * r, n = Math.max(items.length, 1), hueco = n > 1 ? 4 : 0, largo = C / n - hueco;
  const segs = items.map((it, i) => {
    const color = it.completado ? (it.tipo === "ej" ? "var(--azul)" : "var(--amarillo)") : "";
    return `<circle class="seg ${it.completado ? "" : "pend"}" data-seg="${it.tipo}${it.id}" cx="66" cy="66" r="${r}"
      style="${color ? `stroke:${color};` : ""}stroke-dasharray:${largo} ${C - largo};stroke-dashoffset:${-i * (C / n)}"/>`;
  }).join("");
  const hechos = items.filter(i => i.completado).length;
  return `<div class="disco" role="img" aria-label="${hechos} de ${items.length} completados">
    <svg viewBox="0 0 132 132">${segs}</svg>
    <div class="disco-centro"><b id="contador">${hechos}/${items.length}</b><small>hoy</small></div></div>`;
}

function chipsTotales(t: Totales): string {
  const r = redondearTotales(t);
  return `<span class="chip-dato grande">${Math.round(r.kcal)} kcal</span><span class="chip-dato">P ${r.proteina} g</span><span class="chip-dato">C ${r.carbohidratos} g</span><span class="chip-dato">G ${r.grasa} g</span>`;
}

function textoDescanso(s: number): string {
  if (s <= 0) return "Sin descanso";
  const m = Math.floor(s / 60), r = s % 60;
  return m === 0 ? `${r} s` : r === 0 ? `${m} min` : `${m}:${String(r).padStart(2, "0")} min`;
}

function pintar(cont: HTMLElement, perfil: Perfil, dia: DiaCliente) {
  const items: Item[] = [
    ...dia.ejercicios.map(e => ({ tipo: "ej" as const, id: e.id, completado: e.completado })),
    ...dia.comidas.map(c => ({ tipo: "com" as const, id: c.id, completado: c.completado })),
  ];
  const total = items.length;
  const nombre = esc(perfil.nombre.split(" ")[0]);

  let cuerpo: string;
  if (!dia.tieneProgramaVigente) {
    cuerpo = `<div class="tarjeta descanso-hero">${icono("calendario")}<h2>Aún no tienes programa</h2>
      <p class="sub">No tienes ningún programa vigente. Contacta a tu entrenador o nutriólogo para que te asigne uno.</p></div>`;
  } else if (total === 0) {
    cuerpo = `<div class="tarjeta descanso-hero">${icono("luna")}<h2>Día de descanso</h2>
      <p class="sub">Hoy es día de descanso programado. ¡Recupera energías!</p></div>`;
  } else {
    const totalDia = sumarTotales(dia.comidas.flatMap(c => c.porciones.map(p =>
      aportePorcion({ alimento_id: p.alimento?.id ?? null, nombre_copia: p.nombre, cantidad: p.cantidad, unidad: p.unidad }, p.alimento))));
    cuerpo = `
      <div id="banner"></div>
      ${dia.ejercicios.length ? `
        <div class="seccion-cab">
          <h2>${icono("pesa")}<span>Entrenamiento<span class="sub">${esc(dia.rutina ?? "")}</span></span></h2>
          <button class="btn chico secundario" data-todo="ej">${icono("check")}Marcar todo</button>
        </div>
        ${dia.ejercicios.map(e => `
          <label class="tarjeta item-check ejercicio ${e.completado ? "hecho" : ""}">
            <input type="checkbox" data-ej="${e.id}" ${e.completado ? "checked" : ""} />
            <span class="check-circulo">${icono("check")}</span>
            <div class="item-cuerpo">
              <span class="nombre">${esc(e.nombre)}</span>
              <div class="chips">
                <span class="chip-dato grande">${e.series} × ${esc(e.repeticiones)}</span>
                <span class="chip-dato">${e.carga_kg > 0 ? `${e.carga_kg} kg` : "Peso corporal"}</span>
                ${e.descanso_seg > 0 ? `<button type="button" class="chip-dato" data-descanso="${e.descanso_seg}" style="border:0;cursor:pointer;font:inherit;font-weight:600;font-size:14px" title="Iniciar temporizador">${icono("reloj")}${textoDescanso(e.descanso_seg)}</button>` : ""}
              </div>
              ${e.descripcion ? `<details><summary>Cómo hacerlo</summary><p class="sub" style="margin:6px 0 0">${esc(e.descripcion)}</p></details>` : ""}
            </div>
          </label>`).join("")}` : (dia.rutina ? `<div class="tarjeta vacio">${icono("luna")}Hoy no tienes ejercicios: día de descanso del entrenamiento.</div>` : "")}
      ${dia.comidas.length ? `
        <div class="seccion-cab">
          <h2>${icono("plato")}<span>Alimentación<span class="sub">${esc(dia.plan ?? "")}</span></span></h2>
          <button class="btn chico secundario" data-todo="com">${icono("check")}Marcar todo</button>
        </div>
        <div class="totales-dia">${chipsTotales(totalDia)}</div>
        ${dia.comidas.map(c => {
          const kcal = sumarTotales(c.porciones.map(p => aportePorcion({ alimento_id: p.alimento?.id ?? null, nombre_copia: p.nombre, cantidad: p.cantidad, unidad: p.unidad }, p.alimento))).kcal;
          return `
          <label class="tarjeta item-check comida ${c.completado ? "hecho" : ""}">
            <input type="checkbox" data-com="${c.id}" ${c.completado ? "checked" : ""} />
            <span class="check-circulo">${icono("check")}</span>
            <div class="item-cuerpo">
              <div class="fila-titulo"><span class="nombre" style="margin:0">${ETIQUETA_COMIDA[c.tipo]}</span><span class="kcal-comida">${Math.round(kcal)} kcal</span></div>
              <ul class="porciones">${c.porciones.map(p =>
                `<li><span>${esc(p.nombre)}</span><span>${p.cantidad} ${p.unidad === "G" ? "g" : p.unidad === "ML" ? "ml" : p.cantidad === 1 ? "pieza" : "piezas"}</span></li>`).join("")}</ul>
            </div>
          </label>`;
        }).join("")}` : ""}`;
  }

  cont.innerHTML = `
    <section class="hoy-hero ${total > 0 && items.every(i => i.completado) ? "completo" : ""}">
      ${total > 0 ? disco(items) : `<div class="disco">${marcaGrande()}</div>`}
      <div>
        <div class="eyebrow">Hola, ${nombre}</div>
        <h1>Tu día</h1>
        <div class="fecha">${esc(formatoFecha(dia.fecha))}</div>
        ${total > 0 ? `<div class="leyenda">
          ${dia.ejercicios.length ? `<span><i style="background:var(--azul)"></i>${dia.ejercicios.length} ejercicio${dia.ejercicios.length === 1 ? "" : "s"}</span>` : ""}
          ${dia.comidas.length ? `<span><i style="background:var(--amarillo)"></i>${dia.comidas.length} comida${dia.comidas.length === 1 ? "" : "s"}</span>` : ""}
        </div>` : ""}
      </div>
    </section>
    ${cuerpo}
    <details class="tarjeta otro-codigo"><summary>¿Te invitó otro instructor? Captura su código</summary><div id="caja-codigo"></div></details>`;
  formularioCodigo($(cont, "#caja-codigo"), perfil, false);

  const actualizarDisco = () => {
    const hechos = items.filter(i => i.completado).length;
    items.forEach(it => {
      const s = cont.querySelector<SVGCircleElement>(`[data-seg="${it.tipo}${it.id}"]`);
      if (!s) return;
      s.classList.toggle("pend", !it.completado);
      s.style.stroke = it.completado ? (it.tipo === "ej" ? "var(--azul)" : "var(--amarillo)") : "";
    });
    const c = cont.querySelector("#contador"); if (c) c.textContent = `${hechos}/${total}`;
    const completo = total > 0 && hechos === total;
    const hero = $(cont, ".hoy-hero");
    if (completo && !hero.classList.contains("completo")) {
      hero.classList.add("completo");
      const b = cont.querySelector("#banner");
      if (b) b.innerHTML = `<div class="banner-completo">${icono("check")}Día completo. Así se construye la constancia.</div>`;
    } else if (!completo) { hero.classList.remove("completo"); const b = cont.querySelector("#banner"); if (b) b.innerHTML = ""; }
  };

  const marcar = async (chk: HTMLInputElement, valor: boolean) => {
    const esEj = Boolean(chk.dataset.ej);
    const id = Number(esEj ? chk.dataset.ej : chk.dataset.com);
    const it = items.find(i => i.tipo === (esEj ? "ej" : "com") && i.id === id)!;
    chk.checked = valor; it.completado = valor;
    chk.closest(".item-check")!.classList.toggle("hecho", valor);
    actualizarDisco();                                     // respuesta inmediata
    chk.disabled = true;
    try {
      await marcarCumplimiento(esEj ? { rutina_ejercicio_id: id } : { tiempo_comida_id: id }, valor);
    } catch (e) {
      chk.checked = !valor; it.completado = !valor;          // se revierte si el servidor lo rechaza
      chk.closest(".item-check")!.classList.toggle("hecho", !valor);
      actualizarDisco();
      avisar((e as Error).message, "error");
      // Si cambió el día en el servidor, se recarga la vista con la fecha nueva.
      if (/día en curso/.test((e as Error).message)) setTimeout(() => void vistaHoy(cont, perfil), 1500);
      throw e;
    } finally { chk.disabled = false; }
  };

  cont.querySelectorAll<HTMLInputElement>(".item-check input[type=checkbox]").forEach(chk =>
    chk.addEventListener("change", () => { void marcar(chk, chk.checked).catch(() => {}); }));

  cont.querySelectorAll<HTMLButtonElement>("[data-todo]").forEach(b => b.addEventListener("click", async () => {
    const sel = b.dataset.todo === "ej" ? "input[data-ej]" : "input[data-com]";
    const pendientes = [...cont.querySelectorAll<HTMLInputElement>(sel)].filter(c => !c.checked);
    if (pendientes.length === 0) { avisar("Ya estaba todo marcado."); return; }
    b.disabled = true;
    try { for (const c of pendientes) await marcar(c, true); avisar(`${pendientes.length} marcado${pendientes.length === 1 ? "" : "s"}.`); }
    catch { /* el aviso de error ya se mostró */ }
    finally { b.disabled = false; }
  }));

  cont.querySelectorAll<HTMLButtonElement>("[data-descanso]").forEach(b => b.addEventListener("click", ev => {
    ev.preventDefault(); ev.stopPropagation();             // no marcar el ejercicio al tocar el temporizador
    temporizador(Number(b.dataset.descanso));
  }));
}

function marcaGrande(): string {
  return `<svg viewBox="0 0 132 132" style="transform:none"><circle cx="66" cy="66" r="60" fill="var(--azul)"/>
    <circle cx="66" cy="66" r="42" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="3"/><circle cx="66" cy="66" r="16" fill="var(--grafito)"/></svg>`;
}

/** Temporizador de descanso flotante: evita salir a otra app entre series. */
function temporizador(segundos: number) {
  document.querySelector(".temporizador")?.remove();
  const t = document.createElement("div");
  t.className = "aviso temporizador";
  t.setAttribute("role", "timer");
  let resto = segundos;
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  t.innerHTML = `${icono("reloj")}<b style="font:800 24px var(--display);min-width:60px">${fmt(resto)}</b><span>Descanso</span><button class="aviso-accion">Terminar</button>`;
  document.body.appendChild(t);
  const reloj = t.querySelector("b")!;
  const id = setInterval(() => {
    resto -= 1;
    reloj.textContent = fmt(Math.max(resto, 0));
    if (resto <= 0) {
      clearInterval(id);
      t.querySelector("span")!.textContent = "¡A la siguiente serie!";
      navigator.vibrate?.([200, 100, 200]);
      setTimeout(() => t.remove(), 4000);
    }
  }, 1000);
  t.querySelector("button")!.addEventListener("click", () => { clearInterval(id); t.remove(); });
}

/** Formulario para capturar un código de invitación estando ya dentro de la cuenta (CU-12). */
function formularioCodigo(cont: HTMLElement, perfil: Perfil, pantallaCompleta: boolean) {
  cont.innerHTML = `
    ${pantallaCompleta ? `<div class="tarjeta" style="margin-top:22px"><h2>Activa tu cuenta</h2><p class="sub">Para ver tu programa, captura el código de invitación que te dio tu entrenador o nutriólogo.</p>` : ""}
    <form class="f-codigo" novalidate>
      <label>Código de invitación</label>
      <input name="token" value="${esc(tokenDelEnlace() ?? "")}" autocomplete="off" spellcheck="false" />
      <div class="error" hidden></div>
      <div class="acciones"><button class="btn" type="submit">Activar código</button></div>
    </form>
    ${pantallaCompleta ? `</div>` : ""}`;
  const form = cont.querySelector<HTMLFormElement>(".f-codigo")!;
  form.addEventListener("submit", async ev => {
    ev.preventDefault();
    const tok = form.querySelector<HTMLInputElement>("[name=token]")!.value.trim();
    const err = form.querySelector<HTMLElement>(".error")!;
    if (!/^[0-9a-f]{64}$/i.test(tok)) { mostrarErrores(err, ["El código debe tener 64 caracteres (letras a-f y números)."]); return; }
    try {
      await activarCodigo(tok);
      history.replaceState(null, "", location.pathname);
      avisar("Código activado.");
      const raiz = document.getElementById("contenido") ?? cont;
      void vistaHoy(raiz, perfil);
    } catch (e) { mostrarErrores(err, [(e as Error).message]); }
  });
}
