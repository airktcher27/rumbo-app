// Rumbo · lógica del Radar (sin red ni navegador): leer feeds y páginas, clasificar por área,
// respetar robots.txt, armar el resumen semanal y los recordatorios de fechas.
// La usan la app y el revisor de GitHub Actions.
import { AREAS } from "./catalogo.js";

// ---------- texto ----------
const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú",
  ntilde: "ñ", Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ", uuml: "ü", ordm: "º", ordf: "ª", laquo: "«", raquo: "»", ndash: "–", mdash: "—", hellip: "…" };
export function desentidades(s) {
  return String(s ?? "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeChar(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n] ?? m);
}
function safeChar(n) { try { return String.fromCodePoint(n); } catch { return ""; } }
export const sinEtiquetas = (s) => desentidades(String(s ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
export const normal = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// Hash corto y estable (FNV-1a de 32 bits, en base 36). No es criptográfico: solo para reconocer lo ya visto.
export function huella(s) {
  let h = 0x811c9dc5;
  for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

// ---------- feeds RSS / Atom ----------
function etiqueta(bloque, nombre) {
  const m = new RegExp(`<${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</${nombre}>`, "i").exec(bloque);
  return m ? m[1] : "";
}
export function leerFeed(xml, base = "") {
  const items = [];
  const bloques = String(xml).match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of bloques) {
    const titulo = sinEtiquetas(etiqueta(b, "title"));
    let url = sinEtiquetas(etiqueta(b, "link"));
    if (!url) { const m = /<link[^>]*href=["']([^"']+)["']/i.exec(b); if (m) url = desentidades(m[1]); }
    if (!url) url = sinEtiquetas(etiqueta(b, "guid"));
    const fechaTxt = sinEtiquetas(etiqueta(b, "pubDate") || etiqueta(b, "published") || etiqueta(b, "updated") || etiqueta(b, "dc:date"));
    const fecha = Date.parse(fechaTxt) || null;
    const resumen = sinEtiquetas(etiqueta(b, "description") || etiqueta(b, "summary") || etiqueta(b, "content")).slice(0, 400);
    const abs = absoluta(url, base);
    if (titulo && abs) items.push({ titulo, url: abs, fecha, resumen });
  }
  return items;
}

// ---------- páginas: enlaces ----------
export function absoluta(href, base) {
  try {
    const u = new URL(String(href).trim(), base || undefined);
    if (!/^https?:$/.test(u.protocol)) return "";
    u.hash = "";
    return u.href;
  } catch { return ""; }
}
export function extraerEnlaces(html, base) {
  const vistos = new Set();
  const lista = [];
  const re = /<a\b[^>]*?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(String(html)))) {
    const url = absoluta(desentidades(m[1] ?? m[2] ?? m[3] ?? ""), base);
    if (!url) continue;
    let titulo = sinEtiquetas(m[4]);
    if (!titulo) { const t = /title=["']([^"']+)["']/i.exec(m[0]); titulo = t ? desentidades(t[1]).trim() : ""; }
    if (titulo.length < 12 || titulo.length > 300) continue; // menús, íconos y párrafos enteros fuera
    if (vistos.has(url)) continue;
    vistos.add(url);
    lista.push({ titulo, url });
  }
  return lista;
}

// filtro: palabras o trozos separados por «|»; se buscan en el título y en el enlace, sin tildes.
export function pasaFiltro(item, filtro) {
  const partes = String(filtro || "").split("|").map((x) => normal(x.trim())).filter(Boolean);
  if (!partes.length) return true;
  const texto = normal(`${item.titulo} ${item.url} ${item.resumen || ""}`);
  return partes.some((p) => texto.includes(p));
}

// ---------- áreas ----------
export function palabrasDe(ajustesAreas, id) {
  const propias = ajustesAreas?.[id]?.palabras;
  return Array.isArray(propias) && propias.length ? propias : AREAS[id]?.palabras || [];
}
export function clasificar(item, ajustesAreas = {}) {
  const texto = ` ${normal(`${item.titulo} ${item.resumen || ""}`)} `;
  const areas = [];
  for (const id of Object.keys(AREAS)) {
    if (ajustesAreas?.[id]?.activo === false) continue;
    if (palabrasDe(ajustesAreas, id).some((p) => p && texto.includes(normal(p)))) areas.push(id);
  }
  return areas;
}
export const esPsicologia = (item) => /psicolog/.test(normal(`${item.titulo} ${item.resumen || ""}`));

// ¿Entra al radar? Las fuentes que exigen área solo dejan pasar lo de tus áreas o lo de psicología.
export function admitir(item, fuente, ajustesAreas) {
  if (!pasaFiltro(item, fuente.filtro)) return null;
  const areas = clasificar(item, ajustesAreas);
  if (fuente.exigirArea && !areas.length && !esPsicologia(item)) return null;
  return areas;
}

// ---------- robots.txt ----------
// Devuelve una función ruta → true/false para nuestro agente. Sin robots.txt, todo se permite.
export function leerRobots(texto, agente = "rumbo") {
  const grupos = [];
  let actual = null;
  let ultimaFueAgente = false;
  for (const crudo of String(texto || "").split(/\r?\n/)) {
    const linea = crudo.replace(/#.*$/, "").trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(linea);
    if (!m) continue;
    const campo = m[1].toLowerCase();
    const valor = m[2].trim();
    if (campo === "user-agent") {
      if (!ultimaFueAgente) { actual = { agentes: [], reglas: [] }; grupos.push(actual); }
      actual.agentes.push(valor.toLowerCase());
      ultimaFueAgente = true;
    } else {
      ultimaFueAgente = false;
      if (!actual) continue;
      if (campo === "allow" || campo === "disallow") actual.reglas.push({ permitir: campo === "allow", ruta: valor });
    }
  }
  const nuestro = grupos.filter((g) => g.agentes.some((a) => a !== "*" && agente.toLowerCase().includes(a)));
  const elegidos = nuestro.length ? nuestro : grupos.filter((g) => g.agentes.includes("*"));
  const reglas = elegidos.flatMap((g) => g.reglas).filter((r) => r.ruta !== "" || r.permitir);
  const coincide = (patron, ruta) => {
    if (!patron) return false;
    const fin = patron.endsWith("$");
    const p = (fin ? patron.slice(0, -1) : patron).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    return new RegExp("^" + p + (fin ? "$" : "")).test(ruta);
  };
  return (ruta) => {
    let mejor = null;
    for (const r of reglas) {
      if (!coincide(r.ruta, ruta)) continue;
      if (!mejor || r.ruta.length > mejor.ruta.length || (r.ruta.length === mejor.ruta.length && r.permitir)) mejor = r;
    }
    return mejor ? mejor.permitir : true;
  };
}

// ---------- fechas ----------
// Día "civil" en Bogotá (UTC-5, sin horario de verano) como AAAA-MM-DD.
export function hoyBogota(ahora = Date.now()) {
  return new Date(ahora - 5 * 3600e3).toISOString().slice(0, 10);
}
export function diasHasta(fechaISO, ahora = Date.now()) {
  if (!fechaISO) return null;
  const a = Date.parse(hoyBogota(ahora) + "T00:00:00Z");
  const b = Date.parse(fechaISO + "T00:00:00Z");
  if (Number.isNaN(b)) return null;
  return Math.round((b - a) / 864e5);
}
export function diaSemanaBogota(ahora = Date.now()) {
  return new Date(ahora - 5 * 3600e3).getUTCDay(); // 0 domingo … 1 lunes
}

// Todas las fechas a seguir: catálogo + lo que agregaste tú + cierres de ofertas que marcaste.
export function fechasSeguidas({ becas = [], programas = [], propios = [], seguimiento = {}, ofertas = [], marcas = {} }) {
  const lista = [];
  const seguido = (id) => seguimiento[id]?.siguiendo !== false; // por defecto, todo el catálogo se sigue
  for (const x of [...becas, ...programas, ...propios]) {
    if (!seguido(x.id)) continue;
    for (const f of x.fechas || []) if (f.fecha) lista.push({ id: `${x.id}|${f.etiqueta}`, item: x.id, nombre: x.nombre, etiqueta: f.etiqueta, fecha: f.fecha, tipo: f.tipo, url: x.enlace });
  }
  for (const o of ofertas) {
    const m = marcas[o.id];
    if (m?.cierre && m.estado !== "descartada" && m.estado !== "postule") lista.push({ id: `oferta|${o.id}`, item: o.id, nombre: o.titulo, etiqueta: "Cierre de la oferta", fecha: m.cierre, tipo: "cierre", url: o.url });
  }
  return lista.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// ¿Qué recordatorios tocan hoy? enviados: { [id]: [30, 14, …] }
export function recordatoriosPendientes(fechas, dias, enviados = {}, ahora = Date.now()) {
  const salida = [];
  const orden = [...dias].sort((a, b) => b - a);
  for (const f of fechas) {
    const d = diasHasta(f.fecha, ahora);
    if (d === null || d < 0) continue;
    // El umbral más cercano ya alcanzado que no se haya avisado (si el revisor no corrió un día, no se pierde).
    const umbral = orden.filter((u) => d <= u).pop();
    if (umbral === undefined) continue;
    if ((enviados[f.id] || []).includes(umbral)) continue;
    salida.push({ ...f, dias: d, umbral });
  }
  return salida;
}

export function textoDias(d) {
  if (d === 0) return "hoy";
  if (d === 1) return "mañana";
  if (d < 0) return d === -1 ? "ayer" : `hace ${-d} días`;
  return `en ${d} días`;
}

// ---------- resumen semanal ----------
export function armarResumen({ ofertas, cambios = [], proximas = [], urlApp = "" }) {
  const porArea = {};
  for (const o of ofertas) for (const a of o.areas?.length ? o.areas : ["otras"]) porArea[a] = (porArea[a] || 0) + 1;
  const nombres = { forense: "forense", clinica: "clínica", datos: "datos", investigacion: "investigación", otras: "otras" };
  const lineas = [];
  if (ofertas.length) {
    const partes = Object.entries(porArea).sort((a, b) => b[1] - a[1]).map(([a, n]) => `${n} de ${nombres[a] || a}`);
    lineas.push(`${ofertas.length} nuevas: ${partes.join(", ")}.`);
    for (const o of ofertas.slice(0, 8)) lineas.push(`• ${o.titulo.slice(0, 110)}`);
    if (ofertas.length > 8) lineas.push(`…y ${ofertas.length - 8} más en Rumbo.`);
  } else {
    lineas.push("Esta semana no apareció nada nuevo en tus fuentes.");
  }
  for (const c of cambios.slice(0, 4)) lineas.push(`↻ Cambió la página de ${c.nombre}: revisa sus fechas.`);
  for (const p of proximas.slice(0, 3)) lineas.push(`⏳ ${p.nombre}: ${p.etiqueta.toLowerCase()} ${textoDias(p.dias)}.`);
  return {
    titulo: ofertas.length ? `Radar semanal · ${ofertas.length} ${ofertas.length === 1 ? "novedad" : "novedades"}` : "Radar semanal",
    mensaje: lineas.join("\n"),
    prioridad: 3,
    etiquetas: ["compass"],
    url: urlApp,
  };
}
