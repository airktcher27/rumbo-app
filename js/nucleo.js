// Rumbo · utilidades de la app.

export const VERSION = "0.2.0";

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
export const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID().slice(0, 13) : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
export const clonar = (o) => JSON.parse(JSON.stringify(o));

export function escapar(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function preferencia(clave, porDefecto) {
  try {
    const v = localStorage.getItem(`rumbo:${clave}`);
    return v === null ? porDefecto : JSON.parse(v);
  } catch {
    return porDefecto;
  }
}
export function guardarPreferencia(clave, valor) {
  try { localStorage.setItem(`rumbo:${clave}`, JSON.stringify(valor)); } catch {}
}

// Tema de ntfy difícil de adivinar (cualquiera que lo conozca podría leer tus avisos).
export function temaAleatorio() {
  const letras = "abcdefghijkmnpqrstuvwxyz23456789";
  const b = crypto.getRandomValues(new Uint8Array(12));
  return "rumbo-" + [...b].map((x) => letras[x % letras.length]).join("");
}

// ---------- fechas ----------
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const hora = (d) => d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });

export function hace(ts, ahora = Date.now()) {
  if (!ts) return "";
  const s = Math.round((ahora - ts) / 1000);
  if (s < 60) return "hace un momento";
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 12) return `hace ${h} h`;
  return cuando(ts, ahora);
}

export function cuando(ts, ahora = Date.now()) {
  const d = new Date(ts);
  const hoy = new Date(ahora);
  const ayer = new Date(ahora - 864e5);
  const mismoDia = (a, b) => a.toDateString() === b.toDateString();
  if (mismoDia(d, hoy)) return `hoy ${hora(d)}`;
  if (mismoDia(d, ayer)) return `ayer ${hora(d)}`;
  const anio = d.getFullYear() !== hoy.getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${d.getDate()} ${MESES[d.getMonth()]}${anio} ${hora(d)}`;
}

export function dominio(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
// "2027-03-04" → "4 mar 2027" (o "4 de marzo de 2027" con largo)
export function fechaCorta(iso, { largo = false, anio = true } = {}) {
  if (!iso) return "";
  const [a, m, d] = iso.split("-").map(Number);
  if (!a || !m || !d) return iso;
  return largo ? `${d} de ${MESES_LARGOS[m - 1]}${anio ? ` de ${a}` : ""}` : `${d} ${MESES[m - 1]}${anio ? ` ${a}` : ""}`;
}
