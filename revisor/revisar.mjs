// Rumbo · revisor. Lo corre GitHub Actions todos los días a las 7:00 a. m. de Bogotá (y con «Buscar ahora»).
//
// 1. Baja tus datos cifrados de rumbo-datos y los descifra con la contraseña (secreto RUMBO_CLAVE).
// 2. Lee cada fuente activa (RSS o página pública) si su robots.txt lo permite y guarda lo nuevo.
// 3. Manda por ntfy los recordatorios de fechas que tocan hoy y, el día del resumen, el resumen semanal
//    con lo nuevo de la semana y las páginas oficiales de becas que cambiaron.
//
// Este repositorio puede ser público: el registro de cada ejecución lo puede ver cualquiera, así que
// aquí nunca se imprimen enlaces ni títulos; solo cuántas fuentes se leyeron.
import { createGithub } from "../js/comun/github.js";
import { runSync, CAP_GZ } from "../js/comun/sync.js";
import { estable } from "../js/comun/documento.js";
import { pathToFileURL } from "node:url";
import { BECAS, PROGRAMAS, RECORDATORIOS_POR_DEFECTO, FUENTES_POR_DEFECTO } from "../js/catalogo.js";
import { leerFeed, extraerEnlaces, admitir, leerRobots, huella, sinEtiquetas, fechasSeguidas, recordatoriosPendientes,
  armarResumen, diaSemanaBogota, hoyBogota, textoDias } from "../js/radar.js";
import { sin } from "../js/registros.js";

export const VERSION = "0.1.1";
const AGENTE = "Mozilla/5.0 (compatible; Rumbo/0.1; lector personal de convocatorias, una visita al día)";
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_VISTOS = 600;
const MAX_OFERTAS = 400;
const VIDA_OFERTA = 120 * 864e5;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

export function memoria() {
  const registros = new Map();
  const meta = new Map();
  return {
    async getAllRecords() { return [...registros.values()].map((r) => ({ ...r })); },
    async putRecords(lista) { for (const r of lista) registros.set(`${r.col}/${r.id}`, { ...r }); },
    async getMeta(k) { return meta.get(k); },
    async setMeta(k, v) { meta.set(k, v); },
    async delMeta(k) { meta.delete(k); },
  };
}

// Descarga una URL. Nunca lanza: { ok, status, texto } o { error }.
export async function traer(url, { fetchFn = fetch, timeout = 25000, aceptar = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" } = {}) {
  const ctrl = new AbortController();
  const reloj = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetchFn(url, { redirect: "follow", signal: ctrl.signal, headers: { "User-Agent": AGENTE, Accept: aceptar, "Accept-Language": "es-CO,es;q=0.9,en;q=0.6" } });
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.length > MAX_BYTES) return { error: "demasiado grande" };
    const tipo = r.headers.get("content-type") || "";
    const cs = /charset=["']?([\w-]+)/i.exec(tipo)?.[1] || /<meta[^>]+charset=["']?([\w-]+)/i.exec(new TextDecoder("latin1").decode(buf.subarray(0, 4096)))?.[1] || "utf-8";
    let texto;
    try { texto = new TextDecoder(cs).decode(buf); } catch { texto = new TextDecoder("utf-8").decode(buf); }
    return { ok: r.ok, status: r.status, texto };
  } catch (e) {
    return { error: e?.name === "AbortError" ? "no respondió a tiempo" : "no se pudo conectar" };
  } finally {
    clearTimeout(reloj);
  }
}

// robots.txt por sitio, una vez por ronda.
// Sitios del Estado lentos: se espera hasta 30 s y se reintenta una vez. Si aun así no se puede saber qué
// permite el sitio, no se lee (se intenta otro día). portero.motivo(url) dice por qué.
export function crearPortero({ fetchFn = fetch, reintento = 8000 } = {}) {
  const cache = new Map();
  const motivos = new Map();
  const portero = async (url) => {
    let u;
    try { u = new URL(url); } catch { return false; }
    if (!cache.has(u.origin)) {
      const pedir = () => traer(`${u.origin}/robots.txt`, { fetchFn, timeout: 30000, aceptar: "text/plain,*/*" });
      let r = await pedir();
      if (r.error || r.status >= 500) { await espera(reintento); r = await pedir(); }
      // Sin robots.txt (404) se permite. Si responde 401/403 al robots, se toma como «no».
      let regla;
      if (r.error || r.status >= 500) { regla = null; motivos.set(u.origin, r.error || `respondió ${r.status}`); }
      else if (r.status === 401 || r.status === 403) regla = () => false;
      else if (!r.ok) regla = () => true;
      else regla = leerRobots(r.texto, "rumbo");
      cache.set(u.origin, regla);
    }
    const regla = cache.get(u.origin);
    if (!regla) return null;
    return regla(u.pathname + u.search);
  };
  portero.motivo = (url) => { try { return motivos.get(new URL(url).origin) || ""; } catch { return ""; } };
  return portero;
}

export async function avisar(ajustes, aviso, { fetchFn = fetch } = {}) {
  const servidor = (ajustes.ntfyServidor || "https://ntfy.sh").replace(/\/+$/, "");
  const tema = (ajustes.ntfyTema || "").trim();
  if (!tema) return false;
  const cuerpo = { topic: tema, title: aviso.titulo, message: aviso.mensaje, priority: aviso.prioridad || 3, tags: aviso.etiquetas || [] };
  if (aviso.url) { cuerpo.click = aviso.url; cuerpo.actions = [{ action: "view", label: "Abrir", url: aviso.url }]; }
  const headers = { "Content-Type": "application/json" };
  if (ajustes.ntfyToken) headers.Authorization = `Bearer ${ajustes.ntfyToken}`;
  try {
    const r = await fetchFn(servidor + "/", { method: "POST", headers, body: JSON.stringify(cuerpo) });
    return r.ok;
  } catch {
    return false;
  }
}

// Lee una fuente y devuelve los elementos admitidos.
export async function leerFuente(fuente, { fetchFn, portero, ajustesAreas }) {
  const permitido = await portero(fuente.url);
  if (permitido === false) return { error: "Su robots.txt no permite leerla con un programa; quedó en pausa." , bloqueada: true };
  if (permitido === null) return { error: `No pude leer su robots.txt (${portero.motivo?.(fuente.url) || "sin respuesta"}, también al reintentar); lo intento mañana.` };
  const p = await traer(fuente.url, { fetchFn, aceptar: fuente.tipo === "rss" ? "application/rss+xml,application/atom+xml,application/xml,text/xml;q=0.9,*/*;q=0.5" : undefined });
  if (p.error) return { error: `La página ${p.error}.` };
  if (!p.ok) return { error: `La página respondió ${p.status}.` };
  const crudos = fuente.tipo === "rss" ? leerFeed(p.texto, fuente.url) : extraerEnlaces(p.texto, fuente.url);
  if (!crudos.length) return { error: fuente.tipo === "rss" ? "No encontré entradas en el feed." : "No encontré enlaces en la página." };
  const items = [];
  for (const it of crudos) {
    const areas = admitir(it, fuente, ajustesAreas);
    if (areas) items.push({ ...it, areas });
  }
  return { items, total: crudos.length };
}

// Texto visible de una página, para saber si cambió (se ignoran scripts, menús repetidos y números de visitas).
export function huellaPagina(html) {
  const cuerpo = /<main[\s\S]*?<\/main>/i.exec(html)?.[0] || /<body[\s\S]*?<\/body>/i.exec(html)?.[0] || html;
  const texto = sinEtiquetas(cuerpo.replace(/<(nav|header|footer)[\s\S]*?<\/\1>/gi, " "))
    .replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, "")
    .replace(/(visitas|views)\s*:?\s*[\d.,]+/gi, "");
  return { huella: huella(texto), largo: texto.length };
}

export async function revisarTodo({ store, ahora = () => Date.now(), fetchFn = fetch, pedido = "", urlApp = "", pausa = 1500, log = () => {} }) {
  const vivos = (await store.getAllRecords()).filter((r) => !r.deleted);
  const de = (col) => new Map(vivos.filter((r) => r.col === col).map((r) => [r.id, sin(r)]));
  const ajustes = sin(vivos.find((r) => r.col === "ajustes" && r.id === "general") || { col: "ajustes", id: "general" });
  const fuentes = (Array.isArray(ajustes.fuentes) ? ajustes.fuentes : FUENTES_POR_DEFECTO()).filter((f) => f && f.url && f.activo !== false);
  const ofertas = de("ofertas");
  const estadosFuente = de("fuentesEstado");
  const paginas = de("paginas");
  const marcas = de("marcas");
  const seguimiento = Object.fromEntries(de("seguimiento"));
  const propios = [...de("propios")].map(([id, p]) => ({ id, ...p }));
  const avisosPrevios = sin(vivos.find((r) => r.col === "avisos" && r.id === "fechas") || { col: "avisos", id: "fechas" });
  const revPrevio = sin(vivos.find((r) => r.col === "revisor" && r.id === "ultimo") || { col: "revisor", id: "ultimo" });
  const cambios = [];
  const marca = (r) => ({ deleted: false, ...r, updatedAt: ahora(), dev: "revisor" });
  const portero = crearPortero({ fetchFn, reintento: Math.max(pausa, 0) * 5 });
  let leidas = 0, nuevasHoy = 0, avisos = 0, fallidas = 0;

  // 1) Fuentes
  for (const f of fuentes) {
    if (leidas) await espera(pausa);
    const previo = estadosFuente.get(f.id) || null;
    const primera = !previo?.vistos?.length;
    const r = await leerFuente(f, { fetchFn, portero, ajustesAreas: ajustes.areas });
    leidas++;
    const estado = { ...(previo || {}), leidaEn: ahora(), nombre: f.nombre };
    if (r.error) {
      fallidas++;
      estado.error = r.error;
      estado.fallos = (previo?.fallos || 0) + 1;
    } else {
      estado.error = null;
      estado.fallos = 0;
      estado.total = r.total;
      const vistos = new Set(previo?.vistos || []);
      let agregadas = 0;
      for (const it of r.items) {
        const id = huella(it.url);
        if (vistos.has(id)) continue;
        vistos.add(id);
        // La primera lectura de una fuente marca lo que ya había como «ya estaba»: no cuenta como novedad.
        if (primera && agregadas >= 15) continue;
        agregadas++;
        if (!ofertas.has(id)) {
          const oferta = { titulo: it.titulo.slice(0, 240), url: it.url, fuente: f.id, fuenteNombre: f.nombre, grupo: f.grupo || "empleo",
            areas: it.areas, fecha: it.fecha || null, resumen: it.resumen || "", vista: ahora(), nueva: !primera };
          ofertas.set(id, oferta);
          cambios.push(marca({ col: "ofertas", id, ...oferta }));
          if (!primera) nuevasHoy++;
        }
      }
      estado.vistos = [...vistos].slice(-MAX_VISTOS);
      estado.nuevas = agregadas;
    }
    if (!previo || estable(estado) !== estable(previo)) cambios.push(marca({ col: "fuentesEstado", id: f.id, ...estado }));
  }

  // 2) Limpieza: ofertas viejas que no guardaste ni marcaste se borran.
  const guardadas = (id) => ["guardada", "postule", "interesa"].includes(marcas.get(id)?.estado);
  const ordenadas = [...ofertas].sort((a, b) => (b[1].vista || 0) - (a[1].vista || 0));
  ordenadas.forEach(([id, o], i) => {
    if (guardadas(id)) return;
    if (ahora() - (o.vista || 0) > VIDA_OFERTA || i >= MAX_OFERTAS) {
      ofertas.delete(id);
      cambios.push(marca({ col: "ofertas", id, deleted: true }));
    }
  });

  // 3) ¿Toca el resumen semanal? (el día elegido, una vez por semana; o si lo pediste con «Buscar ahora» + resumen)
  const diaResumen = Number.isInteger(ajustes.diaResumen) ? ajustes.diaResumen : 1;
  const hoy = hoyBogota(ahora());
  const tocaResumen = (diaSemanaBogota(ahora()) === diaResumen && revPrevio.ultimoResumen !== hoy) || pedido.startsWith("r:");

  // 4) Páginas oficiales de becas y maestrías: se revisan el día del resumen (o al pedirlo).
  const cambiosPagina = [];
  if (tocaResumen) {
    const items = [...BECAS, ...PROGRAMAS, ...propios].filter((x) => x.enlace && seguimiento[x.id]?.siguiendo !== false);
    for (const x of items) {
      await espera(pausa);
      const previo = paginas.get(x.id) || null;
      const estado = { ...(previo || {}), revisadaEn: ahora() };
      const permitido = await portero(x.enlace);
      if (permitido !== true) {
        estado.error = permitido === false ? "Su robots.txt no permite revisarla con un programa." : `No pude leer su robots.txt (${portero.motivo?.(x.enlace) || "sin respuesta"}).`;
      } else {
        const p = await traer(x.enlace, { fetchFn });
        if (p.error || !p.ok) estado.error = p.error ? `La página ${p.error}.` : `La página respondió ${p.status}.`;
        else if (p.texto.startsWith("%PDF")) {
          estado.error = null;
          const h = huella(p.texto.length + p.texto.slice(0, 2000));
          if (previo?.huella && previo.huella !== h) { estado.cambioEn = ahora(); cambiosPagina.push({ id: x.id, nombre: x.nombre }); }
          estado.huella = h;
        } else {
          estado.error = null;
          const { huella: h } = huellaPagina(p.texto);
          if (previo?.huella && previo.huella !== h) { estado.cambioEn = ahora(); cambiosPagina.push({ id: x.id, nombre: x.nombre }); }
          estado.huella = h;
        }
      }
      if (!previo || estable(estado) !== estable(previo)) cambios.push(marca({ col: "paginas", id: x.id, ...estado }));
    }
  }

  // 5) Recordatorios de fechas (todos los días).
  const dias = Array.isArray(ajustes.recordatorios) && ajustes.recordatorios.length ? ajustes.recordatorios : RECORDATORIOS_POR_DEFECTO();
  const fechas = fechasSeguidas({ becas: BECAS, programas: PROGRAMAS, propios, seguimiento, ofertas: [...ofertas].map(([id, o]) => ({ id, ...o })), marcas: Object.fromEntries(marcas) });
  const enviados = { ...(avisosPrevios.enviados || {}) };
  const pendientes = recordatoriosPendientes(fechas, dias, enviados, ahora());
  if (pendientes.length && ajustes.ntfyTema) {
    const urgente = pendientes.some((p) => p.dias <= 1);
    const aviso = pendientes.length === 1
      ? { titulo: `${pendientes[0].nombre.slice(0, 80)}`, mensaje: `${pendientes[0].etiqueta}: ${textoDias(pendientes[0].dias)} (${pendientes[0].fecha}).`, url: pendientes[0].url || urlApp }
      : { titulo: `${pendientes.length} fechas se acercan`, mensaje: pendientes.slice(0, 8).map((p) => `• ${p.nombre.slice(0, 70)}: ${p.etiqueta.toLowerCase()} ${textoDias(p.dias)}`).join("\n"), url: urlApp ? `${urlApp}#ruta` : "" };
    aviso.prioridad = urgente ? 4 : 3;
    aviso.etiquetas = ["hourglass_flowing_sand"];
    if (await avisar(ajustes, aviso, { fetchFn })) {
      avisos++;
      for (const p of pendientes) enviados[p.id] = [...new Set([...(enviados[p.id] || []), p.umbral])];
    }
  }
  // Se olvidan las fechas que ya pasaron.
  const vigentes = new Set(fechas.map((f) => f.id));
  for (const k of Object.keys(enviados)) if (!vigentes.has(k)) delete enviados[k];
  if (estable(enviados) !== estable(avisosPrevios.enviados || {})) cambios.push(marca({ col: "avisos", id: "fechas", enviados }));

  // 6) Resumen semanal.
  let ultimoResumen = revPrevio.ultimoResumen || null;
  if (tocaResumen) {
    const desde = revPrevio.resumenEn || ahora() - 7 * 864e5;
    const nuevas = [...ofertas.values()].filter((o) => o.nueva && (o.vista || 0) > desde).sort((a, b) => b.vista - a.vista);
    const proximas = recordatoriosPendientes(fechas, [30], {}, ahora()).slice(0, 3);
    const res = armarResumen({ ofertas: nuevas, cambios: cambiosPagina, proximas, urlApp });
    if (!ajustes.ntfyTema || (await avisar(ajustes, res, { fetchFn }))) {
      if (ajustes.ntfyTema) avisos++;
      ultimoResumen = hoy;
    }
  }

  const rev = { ...revPrevio, t: ahora(), leidas, fallidas, nuevas: nuevasHoy, version: VERSION };
  if (pedido) rev.pedido = pedido;
  if (ultimoResumen !== revPrevio.ultimoResumen) { rev.ultimoResumen = ultimoResumen; rev.resumenEn = ahora(); }
  cambios.push(marca({ col: "revisor", id: "ultimo", ...rev }));

  const yo = vivos.find((r) => r.col === "dispositivos" && r.id === "revisor");
  if (!yo || yo.version !== VERSION || ahora() - (yo.seenAt || 0) > 7 * 864e5) {
    cambios.push(marca({ col: "dispositivos", id: "revisor", caps: [CAP_GZ], version: VERSION, name: "GitHub Actions", seenAt: ahora() }));
  }
  for (const c of cambios) if (c.deleted) for (const k of Object.keys(c)) if (!["col", "id", "updatedAt", "dev", "deleted"].includes(k)) delete c[k];

  log(`Fuentes leídas: ${leidas} (con problemas: ${fallidas}) · novedades: ${nuevasHoy} · avisos: ${avisos}${tocaResumen ? " · resumen semanal" : ""}`);
  return { cambios, leidas, nuevas: nuevasHoy, avisos, tocaResumen };
}

export async function ejecutar({ gh, clave, pedido = "", log = () => {}, ...opciones }) {
  if (!(await gh.get())) {
    log("Todavía no hay datos: abre Rumbo y conéctalo con GitHub.");
    return { cambios: [] };
  }
  const store = memoria();
  const getPassphrase = async () => clave;
  await runSync({ store, gh, getPassphrase });
  const res = await revisarTodo({ store, pedido, log, ...opciones });
  if (res.cambios.length) {
    await store.putRecords(res.cambios);
    await runSync({ store, gh, getPassphrase });
  }
  return res;
}

export async function principal(env = process.env) {
  const token = env.RUMBO_TOKEN;
  const clave = env.RUMBO_CLAVE;
  if (!token || !clave) {
    console.log("::notice::Faltan los secretos RUMBO_TOKEN y RUMBO_CLAVE (ver README). No se revisó nada.");
    return 0;
  }
  const [owner, repo] = (env.RUMBO_DATOS || "").split("/");
  const gh = createGithub({ owner, repo: repo || "rumbo-datos", branch: "main", path: "datos.enc.json", token, fetchFn: fetch });
  const urlApp = owner ? `https://${owner.toLowerCase()}.github.io/rumbo-app/` : "";
  await ejecutar({ gh, clave, pedido: env.RUMBO_PEDIDO || "", urlApp, log: (m) => console.log(m) });
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().then(
    (c) => process.exit(c),
    (e) => {
      const pistas = {
        WRONG_KEY: "La contraseña (RUMBO_CLAVE) no abre los datos.",
        BAD_TOKEN: "El token (RUMBO_TOKEN) no es válido o venció.",
        FORBIDDEN: "El token no tiene permiso sobre rumbo-datos.",
        REPO_NOT_FOUND: "No encuentro rumbo-datos con ese token.",
      };
      console.log(`::error::${pistas[e?.code] || `Falló la revisión (${e?.code || e?.name || "error"}).`}`);
      process.exit(1);
    }
  );
}
