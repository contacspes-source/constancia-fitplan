/**
 * presentacion/ui.ts — Utilidades de interfaz compartidas por las pantallas:
 * escape de HTML, íconos, marco con navegación, modal de confirmación
 * (ERS §3.1.1), avisos con acción y estados de carga.
 */
import type { Perfil } from "@/tipos";

/** Escapa texto capturado por usuarios antes de insertarlo en HTML. */
export function esc(v: unknown): string {
  return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export function $<T extends HTMLElement = HTMLElement>(raiz: ParentNode, sel: string): T {
  const el = raiz.querySelector<T>(sel);
  if (!el) throw new Error(`No se encontró ${sel}`);
  return el;
}

// ---------- Íconos (trazo de 2 px, heredan el color del texto) ----------------
const TRAZOS: Record<string, string> = {
  clientes: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.7.8 2.7 2.5 3 5.2"/>',
  pesa: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  plato: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  salir: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l4-4-4-4M14 12H4"/>',
  copiar: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
  compartir: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1"/>',
  mensaje: '<path d="M20 11.5a8 8 0 0 1-11.6 7.1L4 20l1.4-4.2A8 8 0 1 1 20 11.5Z"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  basura: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  editar: '<path d="M14.5 5.5l4 4L8 20H4v-4L14.5 5.5Z"/>',
  cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
  duplicar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>',
  reloj: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 2M9.5 2.5h5"/>',
  luna: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z"/>',
  flecha: '<path d="M9 5l7 7-7 7"/>',
  alerta: '<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.5M12 17.2v.1"/>',
};
export function icono(nombre: keyof typeof TRAZOS | string, clase = ""): string {
  return `<svg class="ico ${clase}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRAZOS[nombre] ?? ""}</svg>`;
}

export function iniciales(nombre: string): string {
  const p = nombre.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

// ---------- Navegación entre pestañas (la registra el router) -----------------
export interface OpcionesVista { programa?: { id: number; nombre: string } }
let navegador: ((id: string, op?: OpcionesVista) => void) | null = null;
export function registrarNavegador(f: typeof navegador) { navegador = f; }
/** Cambia de pestaña desde cualquier pantalla (p. ej., "Asignar ahora" tras guardar una rutina). */
export function irA(id: string, op?: OpcionesVista) { navegador?.(id, op); }

/** Ventana modal de confirmación para acciones destructivas. */
export function confirmar(mensaje: string, textoAceptar = "Eliminar"): Promise<boolean> {
  return new Promise(resolve => {
    const fondo = document.createElement("div");
    fondo.className = "modal-fondo";
    fondo.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-texto">
        <p id="modal-texto">${esc(mensaje)}</p>
        <div class="acciones fin">
          <button class="btn fantasma" data-r="no">Cancelar</button>
          <button class="btn peligro" data-r="si">${esc(textoAceptar)}</button>
        </div>
      </div>`;
    const cerrar = (r: boolean) => { fondo.remove(); document.removeEventListener("keydown", tecla); resolve(r); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar(false); };
    fondo.addEventListener("click", e => {
      const r = (e.target as HTMLElement).closest<HTMLElement>("[data-r]")?.dataset.r;
      if (r) cerrar(r === "si"); else if (e.target === fondo) cerrar(false);
    });
    document.addEventListener("keydown", tecla);
    document.body.appendChild(fondo);
    fondo.querySelector<HTMLButtonElement>("[data-r=no]")!.focus();
  });
}

/** Hoja modal genérica (en el celular sube desde abajo). Devuelve el contenedor y una función para cerrarla. */
export function hoja(titulo: string, html: string): { cont: HTMLElement; cerrar: () => void } {
  const fondo = document.createElement("div");
  fondo.className = "modal-fondo hoja-fondo";
  fondo.innerHTML = `
    <div class="modal hoja" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
      <div class="hoja-cab"><h2>${esc(titulo)}</h2><button class="btn icono-solo fantasma" data-cerrar aria-label="Cerrar">${icono("cerrar")}</button></div>
      <div class="hoja-cuerpo">${html}</div>
    </div>`;
  const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar(); };
  const cerrar = () => { fondo.remove(); document.removeEventListener("keydown", tecla); };
  fondo.addEventListener("click", e => { if (e.target === fondo || (e.target as HTMLElement).closest("[data-cerrar]")) cerrar(); });
  document.addEventListener("keydown", tecla);
  document.body.appendChild(fondo);
  return { cont: fondo.querySelector<HTMLElement>(".hoja-cuerpo")!, cerrar };
}

/** Aviso breve en la parte inferior; opcionalmente con un botón de acción ("Asignar ahora"). */
export function avisar(texto: string, tipo: "ok" | "error" = "ok", accion?: { texto: string; alPulsar: () => void }) {
  document.querySelectorAll(".aviso").forEach(a => a.remove());
  const a = document.createElement("div");
  a.className = `aviso aviso-${tipo}`;
  a.setAttribute("role", "status");
  a.innerHTML = `<span>${esc(texto)}</span>${accion ? `<button class="aviso-accion">${esc(accion.texto)}</button>` : ""}`;
  if (accion) a.querySelector("button")!.addEventListener("click", () => { a.remove(); accion.alPulsar(); });
  document.body.appendChild(a);
  setTimeout(() => a.remove(), accion ? 8000 : tipo === "error" ? 6000 : 3000);
}

/** Lista de errores (formato RS-01) dentro de un contenedor. */
export function mostrarErrores(cont: HTMLElement, errores: string[]) {
  cont.innerHTML = errores.map(e => `<div>${esc(e)}</div>`).join("");
  cont.hidden = errores.length === 0;
  if (errores.length) cont.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

export const ETIQUETA_ROL: Record<Perfil["rol"], string> = {
  ADMIN: "Administrador", ENTRENADOR: "Entrenador", NUTRIOLOGO: "Nutriólogo", CLIENTE: "Cliente",
};

export const DIAS = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export interface Pestana { id: string; texto: string; icono: string }

/** Encabezado común y, si hay pestañas, barra de navegación (abajo en el celular). Devuelve el contenedor de contenido. */
export function marco(raiz: HTMLElement, perfil: Perfil, alSalir: () => void, pestanas?: Pestana[], activa?: string, alCambiar?: (id: string) => void): HTMLElement {
  raiz.innerHTML = `
    <header class="barra-sup">
      <div class="marca">${marcaSvg()}<span>Constancia<b>FitPlan</b></span></div>
      ${pestanas ? `<nav class="nav" aria-label="Secciones">${pestanas.map(p =>
        `<button class="nav-btn ${p.id === activa ? "activa" : ""}" data-p="${p.id}" aria-current="${p.id === activa ? "page" : "false"}">${icono(p.icono)}<span>${esc(p.texto)}</span></button>`).join("")}</nav>` : ""}
      <div class="usuario">
        <span class="avatar" title="${esc(perfil.nombre)} · ${ETIQUETA_ROL[perfil.rol]}">${esc(iniciales(perfil.nombre))}</span>
        <span class="usuario-txt"><b>${esc(perfil.nombre.split(" ")[0])}</b><small>${ETIQUETA_ROL[perfil.rol]}</small></span>
        <button class="btn icono-solo fantasma" id="salir" aria-label="Cerrar sesión" title="Cerrar sesión">${icono("salir")}</button>
      </div>
    </header>
    <main id="contenido" class="${pestanas ? "con-nav" : ""}"></main>`;
  $(raiz, "#salir").addEventListener("click", alSalir);
  raiz.querySelectorAll<HTMLButtonElement>(".nav-btn").forEach(b =>
    b.addEventListener("click", () => alCambiar?.(b.dataset.p!)));
  return $(raiz, "#contenido");
}

export function marcarPestana(id: string) {
  document.querySelectorAll<HTMLButtonElement>(".nav-btn").forEach(x => {
    x.classList.toggle("activa", x.dataset.p === id);
    x.setAttribute("aria-current", x.dataset.p === id ? "page" : "false");
  });
}

/** Disco olímpico: emblema de la marca. */
export function marcaSvg(tam = 28): string {
  return `<svg class="marca-ico" width="${tam}" height="${tam}" viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="15" fill="var(--azul)"/><circle cx="16" cy="16" r="10.5" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.5"/>
    <circle cx="16" cy="16" r="4.2" fill="var(--panel)"/><circle cx="16" cy="16" r="2" fill="var(--grafito)"/></svg>`;
}

/** Esqueleto de carga con la forma aproximada del contenido. */
export function cargando(cont: HTMLElement, filas = 3) {
  cont.innerHTML = `<div class="esqueleto" aria-busy="true" aria-label="Cargando">
    <div class="esq esq-titulo"></div>${Array.from({ length: filas }, () => `<div class="esq esq-tarjeta"></div>`).join("")}</div>`;
}

export function formatoFecha(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}

export function fechaCorta(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-MX", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "");
}

export function sumarDias(iso: string, dias: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** Copia texto al portapapeles; devuelve si se pudo. */
export async function copiar(texto: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(texto); return true; } catch { return false; }
}
