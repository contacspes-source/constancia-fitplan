/**
 * presentacion/planes.ts — Planes alimenticios del nutriólogo con cálculo en tiempo real
 * (RS-02, CU-10, CU-11). Los totales del día y la proporción de macronutrientes se
 * recalculan con cada tecla; al guardar se ofrece asignar el plan de inmediato.
 */
import { eliminarPlan, guardarPlan, listarAlimentos, listarPlanes, obtenerPlan } from "@/datos/repositorios";
import { aportePorcion, redondearTotales, sumarTotales, validarPlan } from "@/negocio/nutricion";
import { ETIQUETA_COMIDA, TIPOS_COMIDA } from "@/tipos";
import type { Alimento, Perfil, PlanAlimenticio, PorcionAlimento, TiempoComida, Totales, Unidad } from "@/tipos";
import { $, avisar, cargando, confirmar, esc, icono, irA, mostrarErrores } from "./ui";

export function textoTotales(t: Totales): string {
  const r = redondearTotales(t);
  return `<span><i style="background:var(--azul)"></i>P ${r.proteina} g</span><span><i style="background:var(--amarillo)"></i>C ${r.carbohidratos} g</span><span><i style="background:var(--rojo)"></i>G ${r.grasa} g</span>`;
}

/** Proporción de calorías por macronutriente (4/4/9 kcal por gramo). */
function barraMacros(t: Totales): string {
  const p = t.proteina * 4, c = t.carbohidratos * 4, g = t.grasa * 9, s = p + c + g;
  if (s <= 0) return `<div class="macro-barra"></div>`;
  const pc = (x: number) => (x / s * 100).toFixed(1);
  return `<div class="macro-barra" title="Proteína ${Math.round(p / s * 100)} % · Carbohidratos ${Math.round(c / s * 100)} % · Grasa ${Math.round(g / s * 100)} %">
    <span class="p" style="width:${pc(p)}%"></span><span class="c" style="width:${pc(c)}%"></span><span class="g" style="width:${pc(g)}%"></span></div>`;
}

export async function vistaPlanes(cont: HTMLElement, perfil: Perfil) {
  cargando(cont);
  try {
    const planes = await listarPlanes();
    cont.innerHTML = `
      <div class="cabecera-vista">
        <div><div class="eyebrow">Programas de alimentación</div><h1>Planes</h1></div>
        <button class="btn" id="nuevo">${icono("mas")}Nuevo plan</button>
      </div>
      ${planes.length === 0 ? `<div class="tarjeta vacio">${icono("plato")}<b>Aún no tienes planes.</b><br>Crea el primero para poder asignarlo a tus clientes.</div>` : ""}
      <div class="lista-programas">${planes.map(p => `
        <div class="tarjeta programa" data-editar="${p.id}" role="button" tabindex="0" aria-label="Editar ${esc(p.nombre)}">
          <span class="programa-ico plan">${icono("plato")}</span>
          <div style="min-width:0"><b>${esc(p.nombre)}</b><span class="sub">${p.tiempos} tiempo${p.tiempos === 1 ? "" : "s"} de comida</span></div>
          <div class="acciones">
            <button class="btn chico secundario" data-asignar="${p.id}" data-nombre="${esc(p.nombre)}" title="Asignar a un cliente">${icono("calendario")}<span class="solo-ancho">Asignar</span></button>
            <button class="btn icono-solo fantasma" data-eliminar="${p.id}" data-nombre="${esc(p.nombre)}" aria-label="Eliminar ${esc(p.nombre)}">${icono("basura")}</button>
          </div>
        </div>`).join("")}</div>`;
    $(cont, "#nuevo").addEventListener("click", () => void editorPlan(cont, perfil));
    cont.querySelectorAll<HTMLElement>("[data-editar]").forEach(card => {
      const abrir = () => void editorPlan(cont, perfil, Number(card.dataset.editar));
      card.addEventListener("click", e => { if (!(e.target as HTMLElement).closest("button")) abrir(); });
      card.addEventListener("keydown", e => { if (e.key === "Enter" && e.target === card) abrir(); });
    });
    cont.querySelectorAll<HTMLButtonElement>("[data-asignar]").forEach(b => b.addEventListener("click", () =>
      irA("clientes", { programa: { id: Number(b.dataset.asignar), nombre: b.dataset.nombre! } })));
    cont.querySelectorAll<HTMLButtonElement>("[data-eliminar]").forEach(b =>
      b.addEventListener("click", async () => {
        const ok = await confirmar(`¿Está seguro de eliminar el plan '${b.dataset.nombre}'? Esta acción no se puede deshacer.`);
        if (!ok) return;
        try { await eliminarPlan(Number(b.dataset.eliminar)); avisar("Plan eliminado."); void vistaPlanes(cont, perfil); }
        catch (e) { avisar((e as Error).message, "error"); }
      }));
  } catch (e) { cont.innerHTML = `<div class="tarjeta error caja">${esc((e as Error).message)}</div>`; }
}

async function editorPlan(cont: HTMLElement, perfil: Perfil, id?: number) {
  cargando(cont, 3);
  let alimentos: Alimento[]; let plan: PlanAlimenticio;
  try {
    [alimentos, plan] = await Promise.all([
      listarAlimentos(),
      id !== undefined ? obtenerPlan(id)
        : Promise.resolve<PlanAlimenticio>({ nutriologo_id: perfil.id, nombre: "", es_plantilla: false, origen_id: null, tiempos: [] }),
    ]);
  } catch (e) { cont.innerHTML = `<div class="tarjeta error caja">${esc((e as Error).message)}</div>`; return; }
  const catalogo = new Map(alimentos.map(a => [a.id, a]));

  // Estado editable: los cinco tiempos siempre presentes en pantalla.
  const tiempos: TiempoComida[] = TIPOS_COMIDA.map(tipo => plan.tiempos.find(t => t.tipo === tipo) ?? { tipo, porciones: [] });

  cont.innerHTML = `
    <div class="cabecera-vista">
      <div><button class="enlace" id="cancelar" style="text-decoration:none">← Planes</button><h1>${id ? "Editar plan" : "Nuevo plan"}</h1></div>
    </div>
    <div class="tarjeta">
      <label for="p-nombre" style="margin-top:0">Nombre del plan</label>
      <input id="p-nombre" maxlength="100" value="${esc(plan.nombre)}" placeholder="Ej. Definición 1,900 kcal" />
      <div class="error" id="e-nombre" hidden></div>
    </div>
    <div class="tarjeta totales-plan">
      <div class="fila-titulo"><span class="eyebrow">Total del día</span><span class="sub">calculado por el sistema</span></div>
      <div class="totales-num"><b id="t-kcal">0</b><span class="sub">kcal</span></div>
      <div id="t-barra"></div>
      <div class="macros" id="t-macros"></div>
    </div>
    <div id="tiempos"></div>
    <div class="error caja" id="e-general" hidden></div>
    <div class="barra-guardar"><button class="btn ancho" id="guardar">${icono("check")}Guardar plan</button></div>`;

  const contTiempos = $(cont, "#tiempos");
  const opcionesAlimento = (sel: number | null) => `<option value="">— Elige un alimento —</option>` + alimentos.map(a =>
    `<option value="${a.id}" ${a.id === sel ? "selected" : ""}>${esc(a.nombre)}</option>`).join("");

  const leer = () => {
    contTiempos.querySelectorAll<HTMLElement>(".tiempo").forEach((div, ti) => {
      tiempos[ti].porciones = [...div.querySelectorAll<HTMLElement>(".porcion")].map(p => {
        const sel = p.querySelector<HTMLSelectElement>("[name=alimento]")!;
        const alimento_id = sel.value ? Number(sel.value) : null;
        const a = alimento_id !== null ? catalogo.get(alimento_id) : undefined;
        const cant = p.querySelector<HTMLInputElement>("[name=cantidad]")!.value;
        return {
          alimento_id, nombre_copia: a?.nombre ?? p.dataset.copia ?? "",
          cantidad: cant === "" ? NaN : Number(cant), unidad: p.querySelector<HTMLSelectElement>("[name=unidad]")!.value as Unidad,
        } as PorcionAlimento;
      });
    });
  };

  const recalcular = () => {
    leer();
    let todos: (Totales | null)[] = [];
    contTiempos.querySelectorAll<HTMLElement>(".tiempo").forEach((div, ti) => {
      const aportes = tiempos[ti].porciones.map(p => aportePorcion(p, p.alimento_id !== null ? catalogo.get(p.alimento_id) ?? null : null));
      div.querySelectorAll<HTMLElement>(".porcion").forEach((p, i) => {
        const a = aportes[i];
        p.querySelector<HTMLElement>(".aporte")!.textContent = a ? `${Math.round(a.kcal)} kcal` : "—";
      });
      const sub = sumarTotales(aportes);
      div.querySelector<HTMLElement>(".kcal-tiempo")!.textContent = aportes.length ? `${Math.round(sub.kcal)} kcal` : "";
      todos = todos.concat(aportes);
    });
    const total = sumarTotales(todos);
    $(cont, "#t-kcal").textContent = Math.round(total.kcal).toLocaleString("es-MX");
    $(cont, "#t-barra").innerHTML = barraMacros(total);
    $(cont, "#t-macros").innerHTML = textoTotales(total);
  };

  const pintar = (enfocar?: number) => {
    contTiempos.innerHTML = tiempos.map((t, ti) => `
      <div class="tarjeta tiempo ${t.porciones.length ? "" : "vacio-t"}">
        <div class="fila-titulo"><h3>${ETIQUETA_COMIDA[t.tipo]}</h3><span class="kcal-comida kcal-tiempo"></span></div>
        ${t.porciones.map((p, i) => {
          const retirado = p.alimento_id !== null && !catalogo.has(p.alimento_id) || (p.alimento_id === null && p.nombre_copia !== "");
          return `
          <div class="porcion" ${retirado ? `data-copia="${esc(p.nombre_copia)}"` : ""}>
            <select name="alimento" aria-label="Alimento">${opcionesAlimento(retirado ? null : p.alimento_id)}</select>
            ${retirado ? `<div class="sub">Antes: ${esc(p.nombre_copia)} (ya no está en el catálogo; elija un reemplazo)</div>` : ""}
            <div class="porcion-campos">
              <input name="cantidad" type="number" inputmode="decimal" min="0" step="any" placeholder="Porción" aria-label="Porción" value="${Number.isNaN(p.cantidad) ? "" : p.cantidad}" />
              <select name="unidad" aria-label="Unidad">
                ${(["G", "ML", "PIEZA"] as Unidad[]).map(u => `<option value="${u}" ${u === p.unidad ? "selected" : ""}>${u === "G" ? "g" : u === "ML" ? "ml" : "pieza(s)"}</option>`).join("")}
              </select>
              <span class="aporte"></span>
              <button class="btn icono-solo fantasma" data-quitar="${ti}:${i}" aria-label="Quitar alimento">${icono("cerrar")}</button>
            </div>
          </div>`;
        }).join("")}
        <div class="acciones"><button class="btn chico ${t.porciones.length ? "secundario" : ""}" data-agregar="${ti}">${icono("mas")}Alimento</button></div>
      </div>`).join("");
    contTiempos.querySelectorAll<HTMLButtonElement>("[data-agregar]").forEach(b => b.addEventListener("click", () => {
      const ti = Number(b.dataset.agregar);
      leer(); tiempos[ti].porciones.push({ alimento_id: null, nombre_copia: "", cantidad: 100, unidad: "G" }); pintar(ti);
    }));
    contTiempos.querySelectorAll<HTMLButtonElement>("[data-quitar]").forEach(b => b.addEventListener("click", () => {
      leer(); const [ti, i] = b.dataset.quitar!.split(":").map(Number); tiempos[ti].porciones.splice(i, 1); pintar();
    }));
    recalcular();
    if (enfocar !== undefined) {
      const sels = contTiempos.querySelectorAll<HTMLElement>(".tiempo")[enfocar].querySelectorAll<HTMLSelectElement>("[name=alimento]");
      sels[sels.length - 1]?.focus();
    }
  };
  contTiempos.addEventListener("input", recalcular);
  contTiempos.addEventListener("change", recalcular);
  pintar();

  $(cont, "#cancelar").addEventListener("click", () => void vistaPlanes(cont, perfil));
  $(cont, "#guardar").addEventListener("click", async () => {
    leer();
    const p: PlanAlimenticio = { ...plan, nombre: $<HTMLInputElement>(cont, "#p-nombre").value, tiempos };
    const res = validarPlan(p, catalogo);
    mostrarErrores($(cont, "#e-nombre"), res.errores.filter(m => m.includes("Nombre del plan")));
    mostrarErrores($(cont, "#e-general"), res.errores.filter(m => !m.includes("Nombre del plan")));
    if (!res.ok) { avisar("Hay campos por corregir.", "error"); return; }
    const btn = $<HTMLButtonElement>(cont, "#guardar"); btn.disabled = true;
    try {
      const nuevoId = await guardarPlan(p);
      avisar("Plan guardado.", "ok", { texto: "Asignar ahora", alPulsar: () => irA("clientes", { programa: { id: nuevoId, nombre: p.nombre.trim() } }) });
      void vistaPlanes(cont, perfil);
    } catch (e) { mostrarErrores($(cont, "#e-general"), [(e as Error).message]); btn.disabled = false; }
  });
}
