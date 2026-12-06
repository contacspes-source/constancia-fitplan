/**
 * presentacion/router.ts — Dirige a cada rol a su pantalla de inicio (CU-01, RS-14).
 * El cliente llega a su Vista del Día sin pasos intermedios (0 clics tras entrar).
 * Los instructores navegan entre Clientes y Rutinas/Planes con la barra inferior.
 */
import type { Perfil } from "@/tipos";
import { cerrarSesion } from "@/datos/sesion";
import { vistaClientes } from "./clientes";
import { vistaHoy } from "./hoy";
import { vistaPlanes } from "./planes";
import { vistaRutinas } from "./rutinas";
import { esc, marcarPestana, marco, registrarNavegador, type OpcionesVista } from "./ui";

export function irAInicio(raiz: HTMLElement, perfil: Perfil, alSalir: () => void) {
  const salir = () => { void cerrarSesion().then(alSalir); };

  if (perfil.rol === "CLIENTE") {
    void vistaHoy(marco(raiz, perfil, salir), perfil);
    return;
  }

  if (perfil.rol === "ADMIN") {
    // ADR-004: la interfaz del Administrador queda fuera de la v1.0 (catálogos por SQL).
    marco(raiz, perfil, salir).innerHTML = `
      <div class="tarjeta" style="margin-top:22px"><h2>Administración</h2>
      <p>Hola, ${esc(perfil.nombre)}. En la versión 1.0 los catálogos de ejercicios y alimentos se mantienen
      desde el SQL Editor de Supabase (ver <code>docs/DECISIONES.md</code>, ADR-004).</p></div>`;
    return;
  }

  const esEntrenador = perfil.rol === "ENTRENADOR";
  const programas = esEntrenador
    ? { id: "programas", texto: "Rutinas", icono: "pesa", vista: vistaRutinas }
    : { id: "programas", texto: "Planes", icono: "plato", vista: vistaPlanes };
  const pestanas = [{ id: "clientes", texto: "Clientes", icono: "clientes" }, { id: programas.id, texto: programas.texto, icono: programas.icono }];
  const abrir = (id: string, op?: OpcionesVista) => {
    marcarPestana(id);
    const cont = raiz.querySelector<HTMLElement>("#contenido")!;
    window.scrollTo({ top: 0 });
    void (id === "clientes" ? vistaClientes(cont, perfil, op) : programas.vista(cont, perfil));
  };
  registrarNavegador(abrir);
  marco(raiz, perfil, salir, pestanas, "clientes", id => abrir(id));
  abrir("clientes");
}
