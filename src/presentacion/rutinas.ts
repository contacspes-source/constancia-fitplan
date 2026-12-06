/**
 * presentacion/rutinas.ts — Gestión de rutinas del entrenador (RS-01, CU-07..CU-09).
 * Editor por día de la semana: pestañas L-D, copiar un día a otros, y cada ejercicio
 * nuevo hereda los valores del anterior. Al guardar se ofrece asignarla de inmediato.
 */
import { eliminarRutina, guardarRutina, listarEjercicios, listarRutinas, obtenerRutina } from "@/datos/repositorios";
import { validarEjercicio, validarRutina } from "@/negocio/validacion";
import type { Ejercicio, EjercicioRutina, Perfil, Rutina } from "@/tipos";
import { $, avisar, cargando, confirmar, DIAS, esc, hoja, icono, irA, mostrarErrores } from "./ui";

export async function vistaRutinas(cont: HTMLElement, perfil: Perfil) {
  cargando(cont);
  try {
    const rutinas = await listarRutinas();
    cont.innerHTML = `
      <div class="cabecera-vista">
        <div><div class="eyebrow">Programas de entrenamiento</div><h1>Rutinas</h1></div>
        <button class="btn" id="nueva">${icono("mas")}Nueva rutina</button>
      </div>
      ${rutinas.length === 0 ? `<div class="tarjeta vacio">${icono("pesa")}<b>Aún no tienes rutinas.</b><br>Crea la primera para poder asignarla a tus clientes.</div>` : ""}
      <div class="lista-programas">${rutinas.map(r => `
        <div class="tarjeta programa" data-editar="${r.id}" role="button" tabindex="0" aria-label="Editar ${esc(r.nombre)}">
          <span class="programa-ico">${icono("pesa")}</span>
          <div style="min-width:0"><b>${esc(r.nombre)}</b>
            <span class="sub">${r.ejercicios} ejercicio${r.ejercicios === 1 ? "" : "s"}${r.objetivo ? " · " + esc(r.objetivo) : ""}</span></div>
          <div class="acciones">
            <button class="btn chico secundario" data-asignar="${r.id}" data-nombre="${esc(r.nombre)}" title="Asignar a un cliente">${icono("calendario")}<span class="solo-ancho">Asignar</span></button>
            <button class="btn icono-solo fantasma" data-eliminar="${r.id}" data-nombre="${esc(r.nombre)}" aria-label="Eliminar ${esc(r.nombre)}">${icono("basura")}</button>
          </div>
        </div>`).join("")}</div>`;
    $(cont, "#nueva").addEventListener("click", () => void editorRutina(cont, perfil));
    cont.querySelectorAll<HTMLElement>("[data-editar]").forEach(card => {
      const abrir = () => void editorRutina(cont, perfil, Number(card.dataset.editar));
      card.addEventListener("click", e => { if (!(e.target as HTMLElement).closest("button")) abrir(); });
      card.addEventListener("keydown", e => { if (e.key === "Enter" && e.target === card) abrir(); });
    });
    cont.querySelectorAll<HTMLButtonElement>("[data-asignar]").forEach(b => b.addEventListener("click", () =>
      irA("clientes", { programa: { id: Number(b.dataset.asignar), nombre: b.dataset.nombre! } })));
    cont.querySelectorAll<HTMLButtonElement>("[data-eliminar]").forEach(b =>
      b.addEventListener("click", async () => {
        const ok = await confirmar(`¿Está seguro de eliminar la rutina '${b.dataset.nombre}'? Esta acción no se puede deshacer.`);
        if (!ok) return;
        try { await eliminarRutina(Number(b.dataset.eliminar)); avisar("Rutina eliminada."); void vistaRutinas(cont, perfil); }
        catch (e) { avisar((e as Error).message, "error"); }
      }));
  } catch (e) { cont.innerHTML = `<div class="tarjeta error caja">${esc((e as Error).message)}</div>`; }
}

/** Ejercicio nuevo: hereda series, repeticiones, carga y descanso del modelo (el anterior del día). */
function filaNueva(dia: number, modelo?: EjercicioRutina): EjercicioRutina {
  return modelo
    ? { ejercicio_id: 0, dia_semana: dia, series: modelo.series, repeticiones: modelo.repeticiones, carga_kg: modelo.carga_kg, descanso_seg: modelo.descanso_seg }
    : { ejercicio_id: 0, dia_semana: dia, series: 3, repeticiones: "10-12", carga_kg: 0, descanso_seg: 60 };
}

async function editorRutina(cont: HTMLElement, perfil: Perfil, id?: number) {
  cargando(cont, 2);
  let catalogo: Ejercicio[]; let rutina: Rutina;
  try {
    [catalogo, rutina] = await Promise.all([
      listarEjercicios(),
      id !== undefined ? obtenerRutina(id)
        : Promise.resolve<Rutina>({ entrenador_id: perfil.id, nombre: "", objetivo: null, es_plantilla: false, origen_id: null, ejercicios: [] }),
    ]);
  } catch (e) { cont.innerHTML = `<div class="tarjeta error caja">${esc((e as Error).message)}</div>`; return; }

  const grupos = [...new Set(catalogo.map(e => e.grupo_muscular))];
  const opcionesEjercicio = (sel: number) => `<option value="0">— Elige un ejercicio —</option>` + grupos.map(g =>
    `<optgroup label="${esc(g)}">${catalogo.filter(e => e.grupo_muscular === g).map(e =>
      `<option value="${e.id}" ${e.id === sel ? "selected" : ""}>${esc(e.nombre)}</option>`).join("")}</optgroup>`).join("");

  // Día visible: el primero con ejercicios, o el lunes.
  let diaActivo = [...rutina.ejercicios].sort((a, b) => a.dia_semana - b.dia_semana)[0]?.dia_semana ?? 1;

  cont.innerHTML = `
    <div class="cabecera-vista">
      <div><button class="enlace" id="cancelar" style="text-decoration:none">← Rutinas</button><h1>${id ? "Editar rutina" : "Nueva rutina"}</h1></div>
    </div>
    <div class="tarjeta">
      <label for="r-nombre" style="margin-top:0">Nombre de la rutina</label>
      <input id="r-nombre" maxlength="100" value="${esc(rutina.nombre)}" placeholder="Ej. Fuerza tren completo" />
      <div class="error" id="e-nombre" hidden></div>
      <label for="r-objetivo">Descripción u objetivo (opcional)</label>
      <textarea id="r-objetivo" rows="2" placeholder="Ej. 3 días por semana, progresión lineal">${esc(rutina.objetivo ?? "")}</textarea>
    </div>
    <div class="fila-titulo" style="margin-top:18px"><h3 style="margin:0">Semana</h3><span class="sub">Los días sin ejercicios son de descanso</span></div>
    <div class="dias-tabs" id="tabs" role="tablist"></div>
    <div id="filas"></div>
    <div class="error" id="e-lista" hidden></div>
    <div class="error caja" id="e-general" hidden></div>
    <div class="barra-guardar"><button class="btn ancho" id="guardar">${icono("check")}Guardar rutina</button></div>`;

  const filas = $(cont, "#filas");
  const leerFila = (div: HTMLElement): EjercicioRutina => {
    const v = (n: string) => div.querySelector<HTMLInputElement>(`[name=${n}]`)!.value.trim();
    const num = (n: string) => (v(n) === "" ? NaN : Number(v(n)));
    return {
      id: div.dataset.id ? Number(div.dataset.id) : undefined,
      ejercicio_id: Number(v("ejercicio_id")), dia_semana: Number(div.dataset.dia),
      series: num("series"), repeticiones: v("repeticiones"), carga_kg: num("carga_kg"), descanso_seg: num("descanso_seg"),
    };
  };
  // El orden del DOM (por día) es el orden de la lista: los índices coinciden con los de validarRutina.
  const leerTodas = () => [...filas.querySelectorAll<HTMLElement>(".fila-ej")].map(leerFila);

  const pintarTabs = (lista: EjercicioRutina[], conError = new Set<number>()) => {
    $(cont, "#tabs").innerHTML = DIAS.slice(1).map((d, k) => {
      const dia = k + 1, n = lista.filter(e => e.dia_semana === dia).length;
      return `<button class="dia-tab ${n ? "entrena" : ""} ${dia === diaActivo ? "activa" : ""}" role="tab" aria-selected="${dia === diaActivo}" data-dia="${dia}" title="${d}">
        ${d.slice(0, 1)}${conError.has(dia) ? `<span style="color:var(--rojo)">•</span>` : ""}<small>${n ? n : "—"}</small></button>`;
    }).join("");
    cont.querySelectorAll<HTMLButtonElement>(".dia-tab").forEach(b => b.addEventListener("click", () => mostrarDia(Number(b.dataset.dia))));
  };
  const mostrarDia = (dia: number) => {
    diaActivo = dia;
    filas.querySelectorAll<HTMLElement>(".dia-panel").forEach(p => { p.hidden = Number(p.dataset.dia) !== dia; });
    cont.querySelectorAll<HTMLButtonElement>(".dia-tab").forEach(b => {
      b.classList.toggle("activa", Number(b.dataset.dia) === dia); b.setAttribute("aria-selected", String(Number(b.dataset.dia) === dia));
    });
  };

  const pintar = (entrada: EjercicioRutina[]) => {
    const lista = [...entrada].sort((a, b) => a.dia_semana - b.dia_semana);
    let n = 0;
    pintarTabs(lista);
    filas.innerHTML = DIAS.slice(1).map((nombreDia, k) => {
      const dia = k + 1;
      const delDia = lista.filter(e => e.dia_semana === dia);
      return `
      <div class="tarjeta dia-panel" data-dia="${dia}" ${dia === diaActivo ? "" : "hidden"} role="tabpanel">
        <div class="fila-titulo">
          <h3>${nombreDia}</h3>
          ${delDia.length ? `<span class="etiqueta ok">${delDia.length} ejercicio${delDia.length === 1 ? "" : "s"}</span>` : `<span class="etiqueta">Descanso</span>`}
        </div>
        ${delDia.length === 0 ? `<div class="descanso-dia">${icono("luna")}<div>Día de descanso. Agrega un ejercicio o copia otro día.</div></div>` : ""}
        ${delDia.map(e => { const i = n++; return `
        <div class="fila-ej" data-dia="${dia}" ${e.id !== undefined ? `data-id="${e.id}"` : ""}>
          <div class="fila">
            <select name="ejercicio_id" aria-label="Ejercicio">${opcionesEjercicio(e.ejercicio_id)}</select>
            <button class="btn icono-solo fantasma" data-quitar="${i}" aria-label="Quitar ejercicio">${icono("cerrar")}</button>
          </div>
          <div class="rejilla">
            <div><label>Series</label><input name="series" type="number" inputmode="numeric" min="1" max="50" step="1" value="${Number.isNaN(e.series) ? "" : e.series}" /></div>
            <div><label>Reps</label><input name="repeticiones" placeholder="10-12" value="${esc(e.repeticiones)}" /></div>
            <div><label>Carga kg</label><input name="carga_kg" type="number" inputmode="decimal" min="0" step="0.5" value="${Number.isNaN(e.carga_kg) ? "" : e.carga_kg}" /></div>
            <div><label>Descanso s</label><input name="descanso_seg" type="number" inputmode="numeric" min="0" step="5" value="${Number.isNaN(e.descanso_seg) ? "" : e.descanso_seg}" /></div>
          </div>
          <div class="error" data-err hidden></div>
        </div>`; }).join("")}
        <div class="acciones">
          <button class="btn chico" data-agregar="${dia}">${icono("mas")}Ejercicio</button>
          ${delDia.length ? `<button class="btn chico secundario" data-copiar="${dia}">${icono("duplicar")}Copiar día a…</button>
            <button class="enlace" data-descanso="${dia}">Hacer día de descanso</button>` : ""}
        </div>
      </div>`;
    }).join("");

    filas.querySelectorAll<HTMLButtonElement>("[data-quitar]").forEach(b => b.addEventListener("click", () => {
      const l = leerTodas(); l.splice(Number(b.dataset.quitar), 1); pintar(l);
    }));
    filas.querySelectorAll<HTMLButtonElement>("[data-agregar]").forEach(b => b.addEventListener("click", () => {
      const dia = Number(b.dataset.agregar);
      const l = leerTodas();
      const modelo = [...l].reverse().find(e => e.dia_semana === dia) ?? l[l.length - 1];
      l.push(filaNueva(dia, modelo)); pintar(l);
      const ultimos = filas.querySelectorAll<HTMLElement>(`.fila-ej[data-dia="${dia}"]`);
      ultimos[ultimos.length - 1]?.querySelector("select")?.focus();
    }));
    filas.querySelectorAll<HTMLButtonElement>("[data-descanso]").forEach(b => b.addEventListener("click", async () => {
      const dia = Number(b.dataset.descanso);
      if (!await confirmar(`¿Quitar todos los ejercicios del ${DIAS[dia].toLowerCase()} y dejarlo como día de descanso?`, "Hacer descanso")) return;
      pintar(leerTodas().filter(e => e.dia_semana !== dia));
    }));
    filas.querySelectorAll<HTMLButtonElement>("[data-copiar]").forEach(b => b.addEventListener("click", () => copiarDia(Number(b.dataset.copiar))));
  };

  /** Copia los ejercicios de un día a los días elegidos (se agregan a los que ya tengan). */
  const copiarDia = (origen: number) => {
    const { cont: h, cerrar } = hoja(`Copiar ${DIAS[origen].toLowerCase()}`, `
      <p class="sub">Los ejercicios del ${DIAS[origen].toLowerCase()} se agregarán a los días que elijas.</p>
      <div class="copiar-dias">${DIAS.slice(1).map((d, k) => k + 1 === origen ? `<span></span>` :
        `<label class="pill" title="${d}"><input type="checkbox" value="${k + 1}"/><span>${d.slice(0, 2)}</span></label>`).join("")}</div>
      <button class="btn ancho" data-ok>${icono("duplicar")}Copiar</button>`);
    $(h, "[data-ok]").addEventListener("click", () => {
      const destinos = [...h.querySelectorAll<HTMLInputElement>("input:checked")].map(i => Number(i.value));
      if (destinos.length === 0) { avisar("Elige al menos un día.", "error"); return; }
      const l = leerTodas();
      const base = l.filter(e => e.dia_semana === origen);
      destinos.forEach(dia => base.forEach(e => l.push({ ...e, id: undefined, dia_semana: dia })));
      cerrar(); pintar(l);
      avisar(`Copiado a ${destinos.map(d => DIAS[d].toLowerCase()).join(", ")}.`);
    });
  };

  pintar(rutina.ejercicios);
  $(cont, "#cancelar").addEventListener("click", () => void vistaRutinas(cont, perfil));

  const guardar = async () => {
    const r: Rutina = { ...rutina, nombre: $<HTMLInputElement>(cont, "#r-nombre").value, objetivo: $<HTMLTextAreaElement>(cont, "#r-objetivo").value, ejercicios: leerTodas() };
    const res = validarRutina(r);
    // Mensajes junto al campo que los origina (ERS §3.1.1): nombre, lista y cada ejercicio.
    mostrarErrores($(cont, "#e-nombre"), res.errores.filter(m => m.includes("Nombre de la rutina")));
    mostrarErrores($(cont, "#e-lista"), res.errores.filter(m => m.includes("Lista de ejercicios")));
    const diasConError = new Set<number>();
    filas.querySelectorAll<HTMLElement>(".fila-ej").forEach((div, i) => {
      const errs = validarEjercicio(r.ejercicios[i]);
      div.querySelector<HTMLElement>("[data-err]")!.innerHTML = errs.map(e => `<div>${esc(e)}</div>`).join("");
      div.querySelector<HTMLElement>("[data-err]")!.hidden = errs.length === 0;
      if (errs.length) diasConError.add(r.ejercicios[i].dia_semana);
    });
    mostrarErrores($(cont, "#e-general"), []);
    if (!res.ok) {
      pintarTabs(r.ejercicios, diasConError);
      if (diasConError.size && !diasConError.has(diaActivo)) mostrarDia([...diasConError][0]);
      cont.querySelector<HTMLElement>(".error:not([hidden])")?.scrollIntoView({ behavior: "smooth", block: "center" });
      avisar("Hay campos por corregir.", "error");
      return;
    }
    const btn = $<HTMLButtonElement>(cont, "#guardar"); btn.disabled = true;
    try {
      const nuevoId = await guardarRutina(r);
      avisar("Rutina guardada.", "ok", { texto: "Asignar ahora", alPulsar: () => irA("clientes", { programa: { id: nuevoId, nombre: r.nombre.trim() } }) });
      void vistaRutinas(cont, perfil);
    } catch (e) { mostrarErrores($(cont, "#e-general"), [(e as Error).message]); btn.disabled = false; }
  };
  $(cont, "#guardar").addEventListener("click", () => void guardar());
  // Ctrl/Cmd + S guarda sin buscar el botón. Se quita al salir del editor.
  const atajo = (e: KeyboardEvent) => {
    if (!document.body.contains(filas)) { document.removeEventListener("keydown", atajo); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); void guardar(); }
  };
  document.addEventListener("keydown", atajo);
}
