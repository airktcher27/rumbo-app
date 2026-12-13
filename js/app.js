// Rumbo · la app: Radar (ofertas y convocatorias que trae el revisor), Ruta (becas y maestrías con
// sus fechas) y Documentos (lo que piden, en una sola lista). Sincroniza cifrado con rumbo-datos.
import { crearDocumento, ESTADOS } from "./comun/documento.js";
import { aRegistros, desdeRegistros, DEL_REVISOR } from "./registros.js";
import { AREAS, GRUPOS, FUENTES_POR_DEFECTO, busquedasPortales, BUSQUEDAS_POR_DEFECTO, DOCUMENTOS, BECAS, PROGRAMAS, RECORDATORIOS_POR_DEFECTO } from "./catalogo.js";
import { diasHasta, textoDias, fechasSeguidas } from "./radar.js";
import { VERSION, $, $$, nuevoId, clonar, escapar, preferencia, guardarPreferencia, temaAleatorio, hace, cuando, dominio, fechaCorta } from "./nucleo.js";

// Estilos del sistema de diseño "Apps de Mateo" (los colores están en css/temas.css).
const ESTILOS = [
  { id: "sereno", nombre: "Sereno", muestra: ["#f2ede3", "#33452f", "#dce3d0", "#fbf8f2"],
    letra: "Fraunces, Georgia, serif", peso: 400,
    fuentes: "family=Fraunces:opsz,wght@9..144,400;9..144,500&family=Manrope:wght@400;500;600;700" },
  { id: "daylight", nombre: "Daylight", muestra: ["#f7f5f0", "#7c84d6", "#f7de7e", "#1d2252"],
    letra: "Outfit, system-ui, sans-serif", peso: 500,
    fuentes: "family=Outfit:wght@300;400;500;600" },
  { id: "panel", nombre: "Panel", muestra: ["#161714", "#ee6b2f", "#d6d9c2", "#2e2f29"],
    letra: "'Space Grotesk', system-ui, sans-serif", peso: 600,
    fuentes: "family=Space+Grotesk:wght@400;500;600;700&family=DotGothic16" },
  { id: "gatitos", nombre: "Gatitos", muestra: ["#fbf7f0", "#1e1b33", "#f9c393", "#ffffff"],
    letra: "Fredoka, Nunito, sans-serif", peso: 600,
    fuentes: "family=Fredoka:wght@400;500;600;700&family=Nunito:wght@400;600;700;800" },
  { id: "tinta", nombre: "Tinta", muestra: ["#ffffff", "#111111", "#e4e3de", "#111111"],
    letra: "Montserrat, Nunito, sans-serif", peso: 800,
    fuentes: "family=Montserrat:wght@500;600;700;800&family=Nunito:wght@400;600;700;800" },
  // Sobrio viene de la base común (js/apariencia.js); su fuente va dentro de la app, no se pide a Google.
  ...(window.Apariencia ? [window.Apariencia.ESTILO_SOBRIO] : []),
];
// Capa de movimiento (js/movimiento.js). Si no cargó, todo funciona igual, sin animaciones.
const mov = () => window.Movimiento || null;
const conTransicion = (cambio, opciones) => (mov() ? mov().transicion(cambio, opciones) : cambio());
const cambiarTema = (evento, cambio) => (mov() ? mov().cambiarTema(evento, cambio) : cambio());
// Listas vivas: lo que se mueve se desliza a su lugar. Las filas repintadas durante el cambio
// ya salen visibles (si no, su desplazamiento de «aparecer» engaña la medición).
let repintandoVivo = false;
function listaViva(lista, cambio) {
  if (!mov()) { cambio(); return; }
  repintandoVivo = true;
  try { mov().reordenar(lista, cambio); } finally { repintandoVivo = false; }
}
const aparece = () => (repintandoVivo ? "mv-aparece mv-visto" : "mv-aparece");
function estiloCompartido() {
  try { const e = localStorage.getItem("apps:estilo"); if (ESTILOS.some((x) => x.id === e)) return e; } catch {}
  return "sereno";
}

const AJUSTES = () => ({
  ntfyServidor: "https://ntfy.sh", ntfyTema: "", ntfyToken: "", repoApp: "rumbo-app",
  areas: {}, fuentes: FUENTES_POR_DEFECTO(), busquedas: BUSQUEDAS_POR_DEFECTO(), diaResumen: 1, recordatorios: RECORDATORIOS_POR_DEFECTO(),
});
const datosIniciales = () => ({
  ajustes: AJUSTES(), marcas: {}, seguimiento: {}, documentos: {}, propios: {},
  ofertas: {}, fuentesEstado: {}, paginas: {}, avisos: null, revisor: null,
});
const obj = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});

function normalizarDatos(d) {
  if (!d || typeof d !== "object") return datosIniciales();
  d.ajustes = { ...AJUSTES(), ...obj(d.ajustes) };
  const a = d.ajustes;
  a.areas = obj(a.areas);
  if (!Array.isArray(a.fuentes)) a.fuentes = FUENTES_POR_DEFECTO();
  if (!Array.isArray(a.busquedas)) a.busquedas = BUSQUEDAS_POR_DEFECTO();
  if (!Number.isInteger(a.diaResumen)) a.diaResumen = 1;
  if (!Array.isArray(a.recordatorios) || !a.recordatorios.length) a.recordatorios = RECORDATORIOS_POR_DEFECTO();
  for (const k of ["marcas", "seguimiento", "documentos", "propios", "ofertas", "fuentesEstado", "paginas"]) d[k] = obj(d[k]);
  for (const [id, p] of Object.entries(d.propios)) if (!p?.nombre) delete d.propios[id];
  d.avisos ??= null;
  d.revisor ??= null;
  return d;
}

let listo = false;
let datos = datosIniciales();
const sync = await crearDocumento({
  app: "rumbo",
  version: VERSION,
  inicial: datosIniciales,
  aRegistros,
  desdeRegistros,
  pedirContrasena,
  alCambiar: ({ estado: e, mensaje, datosCambiaron }) => {
    if (!listo) return;
    if (datosCambiaron) {
      datos = normalizarDatos(clonar(sync.datos));
      aplicarApariencia();
      pintar();
      revisarPedido();
    }
    pintarEstadoSync(e, mensaje);
  },
});
datos = normalizarDatos(clonar(sync.datos));

// Lo que escribe el revisor (ofertas, estado de fuentes y páginas, avisos, última ronda) siempre
// se toma de lo último sincronizado: así la app nunca pisa ni borra lo que encontró el revisor.
function guardar() {
  const ultimo = sync.datos || {};
  for (const col of DEL_REVISOR) {
    const v = ultimo[col];
    datos[col] = v == null ? (col === "avisos" || col === "revisor" ? null : {}) : clonar(v);
  }
  sync.guardar(clonar(datos));
}

// ---------- apariencia ----------
const K_TEMA = "rumbo:tema";
const TEMAS = ["auto", "claro", "oscuro", "negro"];
function temaDispositivo() {
  try { const t = localStorage.getItem(K_TEMA); if (TEMAS.includes(t)) return t; } catch {}
  return "auto";
}
function aplicarApariencia() {
  if (!ESTILOS.some((x) => x.id === datos.ajustes.estilo)) datos.ajustes.estilo = estiloCompartido();
  const estilo = ESTILOS.find((x) => x.id === datos.ajustes.estilo);
  const tema = temaDispositivo();
  const modo = tema !== "auto" ? tema : matchMedia("(prefers-color-scheme: light)").matches ? "claro" : "oscuro";
  const raiz = document.documentElement;
  raiz.dataset.estilo = estilo.id;
  raiz.dataset.modo = modo;
  raiz.dataset.tema = modo === "claro" ? "claro" : "oscuro";
  const enlace = $("#fuentes-estilo");
  if (enlace) {
    if (estilo.fuentes) {
      const href = `https://fonts.googleapis.com/css2?${estilo.fuentes}&display=swap`;
      if (enlace.href !== href) enlace.href = href;
    } else enlace.removeAttribute("href");
  }
  const fondo = getComputedStyle(raiz).getPropertyValue("--bg").trim() || "#1a1d18";
  $('meta[name="theme-color"]').setAttribute("content", fondo);
  try {
    localStorage.setItem("rumbo:apariencia", JSON.stringify({ tema, estilo: estilo.id, fondo }));
    localStorage.setItem("apps:estilo", estilo.id);
  } catch {}
}
matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => aplicarApariencia());

// ---------- GitHub: el revisor ----------
function configGithub() {
  try {
    const c = JSON.parse(localStorage.getItem("rumbo:sync"));
    return c && c.owner && c.token ? c : null;
  } catch {
    return null;
  }
}
const repoApp = () => (datos.ajustes.repoApp || "rumbo-app").trim();
const cabeceras = (token) => ({
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
});

let rondas = { cargado: false };
async function consultarRondas() {
  const c = configGithub();
  if (!c) { rondas = { cargado: true, sinConexion: true }; pintarRevisor(); return; }
  const url = `https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(repoApp())}/actions/workflows/radar.yml/runs?per_page=8`;
  try {
    let r = await fetch(url, { headers: cabeceras(c.token), cache: "no-store" });
    if (r.status === 401 || r.status === 403) r = await fetch(url, { headers: cabeceras(null), cache: "no-store" });
    if (r.status === 404) rondas = { cargado: true, noEncontrado: true };
    else if (!r.ok) rondas = { cargado: true, fallo: true };
    else {
      const lista = (await r.json()).workflow_runs || [];
      const fecha = (x) => Date.parse(x.updated_at || x.run_started_at || x.created_at);
      const u = lista[0] || null;
      rondas = { cargado: true, ultima: u && { estado: u.status, resultado: u.conclusion, t: fecha(u), url: u.html_url } };
    }
  } catch {
    rondas = { cargado: true, fallo: true };
  }
  pintarRevisor();
}

let pedido = null; // { id, desde }
async function buscarAhora({ resumen = false } = {}) {
  const c = configGithub();
  if (!c) { abrirConectar(); return; }
  if (pedido) return;
  pedido = { id: "", desde: Date.now() };
  pintarRevisor();
  try {
    await sync.sincronizar({ interactivo: true }); // primero suben tus ajustes y fuentes
    const id = (resumen ? "r:" : "") + nuevoId(); // "r:" = manda también el resumen semanal ahora
    const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(repoApp())}/actions/workflows/radar.yml/dispatches`, {
      method: "POST",
      headers: { ...cabeceras(c.token), "Content-Type": "application/json" },
      body: JSON.stringify({ ref: "main", inputs: { pedido: id } }),
    });
    if (r.status !== 204) {
      pedido = null;
      pintarRevisor();
      mostrarToast(r.status === 403 || r.status === 404
        ? "No pude pedir la búsqueda: al token le falta «Actions: Read and write» sobre rumbo-app, o el revisor aún no está en GitHub."
        : `GitHub no aceptó el pedido (${r.status}).`, { largo: true });
      return;
    }
    pedido = { id, desde: Date.now() };
    pintarRevisor();
    mostrarToast(resumen ? "Buscando y armando el resumen… tarda un par de minutos" : "Buscando… tarda cerca de un minuto");
    setTimeout(seguirPedido, 20000);
  } catch {
    pedido = null;
    pintarRevisor();
    mostrarToast("No pude conectar con GitHub.");
  }
}
async function seguirPedido() {
  if (!pedido?.id) return;
  await sync.sincronizar();
  if (!pedido?.id || revisarPedido()) return;
  consultarRondas();
  if (Date.now() - pedido.desde > 6 * 60 * 1000) {
    pedido = null;
    pintarRevisor();
    mostrarToast("La búsqueda está tardando; los resultados llegarán solos.");
    return;
  }
  setTimeout(seguirPedido, 10000);
}
function revisarPedido() {
  if (!pedido?.id || datos.revisor?.pedido !== pedido.id) return false;
  pedido = null;
  const n = datos.revisor?.nuevas || 0;
  mostrarToast(n ? `Listo: ${n} ${n === 1 ? "novedad" : "novedades"}` : "Listo: nada nuevo por ahora");
  consultarRondas();
  pintar();
  return true;
}

function textoRevisor() {
  if (!configGithub()) return { tono: "apagado", texto: "Conecta la app con GitHub para que el revisor busque por ti cada mañana." };
  if (pedido) return { tono: "trabajando", texto: pedido.id ? "Buscando ahora…" : "Pidiendo la búsqueda…" };
  if (!rondas.cargado) return { tono: "apagado", texto: "Consultando el revisor…" };
  if (rondas.noEncontrado) return { tono: "alerta", texto: `No encuentro el revisor en ${configGithub().owner}/${repoApp()}. ¿Ya está subido y público el repo de la app?` };
  if (rondas.fallo) return { tono: "apagado", texto: "No pude consultar el revisor ahora." };
  const u = rondas.ultima;
  if (!u) return { tono: "alerta", texto: "El revisor aún no ha corrido. Crea los secretos en Ajustes → Revisor automático." };
  if (u.estado !== "completed") return { tono: "trabajando", texto: "Buscando ahora…" };
  if (u.resultado !== "success") return { tono: "alerta", texto: `La última búsqueda falló (${hace(u.t)}). Revisa los secretos RUMBO_TOKEN y RUMBO_CLAVE.` };
  const dia = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"][datos.ajustes.diaResumen];
  return { tono: "bien", texto: `Busca cada mañana y te manda el resumen los ${dia} · última vez ${hace(u.t)}` };
}

function pintarRevisor() {
  const t = textoRevisor();
  const sinAvisos = !datos.ajustes.ntfyTema;
  $("#revisor").innerHTML = `
    <div class="revisor-fila">
      <span class="revisor-punto" data-tono="${t.tono}"></span>
      <div class="revisor-texto"><b>Revisor automático</b><span>${escapar(t.texto)}</span></div>
      <button type="button" class="mv-presiona boton" id="boton-buscar" ${pedido ? "disabled" : ""}>${pedido ? "Buscando…" : "Buscar ahora"}</button>
    </div>
    ${sinAvisos ? `<p class="revisor-aviso">Aún no configuras los avisos al celular (resumen semanal y fechas). <button type="button" class="enlace" data-accion-app="ajustes-ntfy">Configurarlos</button></p>` : ""}`;
}

// ---------- pintar ----------
function pintar() {
  pintarRevisor();
  pintarVista();
  pintarRadar();
  pintarRuta();
  pintarDocumentos();
  if ($("#dialogo-item").open && itemAbierto) pintarItem(itemAbierto);
}

const VISTAS = ["radar", "ruta", "documentos"];
const vistaDelHash = () => VISTAS.find((v) => location.hash === `#${v}`) || null;
let vista = vistaDelHash() || preferencia("vista", "radar");
if (!VISTAS.includes(vista)) vista = "radar";
function pintarVista() {
  for (const b of $$("#pestanas [data-vista]")) b.setAttribute("aria-pressed", String(b.dataset.vista === vista));
  for (const v of VISTAS) $(`#vista-${v}`).classList.toggle("oculto", vista !== v);
  const n = ofertas().filter(esNueva).length;
  const ins = $("#insignia-radar");
  ins.textContent = n;
  ins.classList.toggle("oculto", !n);
}
function irAVista(nueva) {
  if (!VISTAS.includes(nueva) || nueva === vista) return;
  const direccion = VISTAS.indexOf(nueva) < VISTAS.indexOf(vista) ? "atras" : "adelante";
  conTransicion(() => { vista = nueva; pintarVista(); }, { direccion });
}
$("#pestanas").addEventListener("click", (e) => {
  const b = e.target.closest("[data-vista]");
  if (!b) return;
  guardarPreferencia("vista", b.dataset.vista);
  if (vistaDelHash()) history.replaceState(null, "", location.pathname + location.search);
  irAVista(b.dataset.vista);
});

// ---------- Radar ----------
const ESTADOS_OFERTA = {
  interesa: { nombre: "Me interesa", corto: "Interesa" },
  guardada: { nombre: "Guardada", corto: "Guardada" },
  postule: { nombre: "Postulé", corto: "Postulé" },
  descartada: { nombre: "Descartada", corto: "Descartada" },
};
const ofertas = () => Object.entries(datos.ofertas).map(([id, o]) => ({ id, ...o })).filter((o) => o.titulo && o.url);
const marcaDe = (id) => datos.marcas[id] || {};
const esNueva = (o) => !!o.nueva && !marcaDe(o.id).estado && !marcaDe(o.id).vista;

let filtroArea = preferencia("filtroArea", "todas");
let filtroGrupo = preferencia("filtroGrupo", "todos");
let filtroEstado = preferencia("filtroEstado", "activas");

function pasaFiltros(o) {
  const m = marcaDe(o.id);
  if (filtroArea !== "todas" && !(o.areas || []).includes(filtroArea)) return false;
  if (filtroGrupo !== "todos" && o.grupo !== filtroGrupo) return false;
  switch (filtroEstado) {
    case "nuevas": return esNueva(o);
    case "guardadas": return m.estado === "guardada" || m.estado === "interesa";
    case "postule": return m.estado === "postule";
    case "descartadas": return m.estado === "descartada";
    case "todas": return true;
    default: return m.estado !== "descartada" && m.estado !== "postule";
  }
}

const chip = (attr, valor, texto, activo, n = null) =>
  `<button type="button" class="chip mv-presiona" data-${attr}="${escapar(valor)}" aria-pressed="${activo}">${escapar(texto)}${n != null ? ` <span class="sutil">${n}</span>` : ""}</button>`;

function pintarRadar() {
  const todas = ofertas();
  const visibles = todas.filter(pasaFiltros).sort((a, b) => Number(esNueva(b)) - Number(esNueva(a)) || (b.vista || 0) - (a.vista || 0));
  const nuevas = todas.filter(esNueva).length;
  const guardadas = todas.filter((o) => ["guardada", "interesa"].includes(marcaDe(o.id).estado)).length;
  $("#resumen-radar").textContent = todas.length
    ? `${nuevas ? `${nuevas} ${nuevas === 1 ? "nueva" : "nuevas"} · ` : ""}${guardadas} guardadas · ${todas.length} en total${datos.revisor?.t ? ` · última búsqueda ${hace(datos.revisor.t)}` : ""}`
    : "";
  $("#boton-marcar-vistas").classList.toggle("oculto", !nuevas);

  const cuenta = (f) => todas.filter((o) => f(o) && o).length;
  $("#filtro-area").innerHTML = chip("area", "todas", "Todas", filtroArea === "todas")
    + Object.entries(AREAS).filter(([id]) => datos.ajustes.areas?.[id]?.activo !== false)
      .map(([id, a]) => chip("area", id, a.nombre, filtroArea === id, cuenta((o) => (o.areas || []).includes(id)))).join("");
  $("#filtro-grupo").innerHTML = chip("grupo", "todos", "Todas las fuentes", filtroGrupo === "todos")
    + Object.entries(GRUPOS).map(([id, n]) => chip("grupo", id, n, filtroGrupo === id, cuenta((o) => o.grupo === id))).join("");
  $("#filtro-estado").value = filtroEstado;

  const lista = $("#lista-ofertas");
  if (!todas.length) {
    lista.innerHTML = `<div class="vacio-grande">
      <p><b>El radar aún no ha traído nada.</b></p>
      <p>Cada mañana el revisor lee las convocatorias de Minciencias, los procesos de la CNSC y las fuentes que agregues (por ejemplo, alertas de Google en RSS). La primera vez solo toma nota de lo que ya había; desde ahí te muestra lo nuevo.</p>
      ${configGithub() ? `<button type="button" class="mv-presiona boton primario" id="boton-buscar-vacio">Buscar ahora</button>` : `<button type="button" class="mv-presiona boton primario" data-accion-app="conectar">Conectar con GitHub</button>`}
    </div>`;
  } else if (!visibles.length) {
    lista.innerHTML = `<p class="vacio">Nada con estos filtros.</p>`;
  } else {
    lista.innerHTML = visibles.map(filaOferta).join("");
  }
  pintarPortales();
  pintarEstadoFuentes();
}

function filaOferta(o) {
  const m = marcaDe(o.id);
  const nueva = esNueva(o);
  const areas = (o.areas || []).map((a) => `<span class="etiqueta area-${a}">${escapar(AREAS[a]?.nombre || a)}</span>`).join("");
  const d = m.cierre ? diasHasta(m.cierre) : null;
  const cierre = m.cierre ? `<span class="etiqueta ${d != null && d <= 7 ? "urgente" : ""}">Cierra ${escapar(fechaCorta(m.cierre, { anio: false }))}${d != null && d >= 0 ? ` · ${textoDias(d)}` : ""}</span>` : "";
  const estado = ESTADOS_OFERTA[m.estado] ? `<span class="etiqueta estado-${m.estado}">${ESTADOS_OFERTA[m.estado].corto}</span>` : "";
  return `<article class="oferta ${aparece()} ${nueva ? "es-nueva" : ""} ${m.estado === "descartada" ? "es-descartada" : ""}" data-oferta="${escapar(o.id)}" data-mv-id="${escapar(o.id)}">
    <div class="oferta-cabeza">
      ${nueva ? `<span class="punto-nuevo" title="Nueva"></span>` : ""}
      <a class="oferta-titulo" href="${escapar(o.url)}" target="_blank" rel="noopener">${escapar(o.titulo)}</a>
    </div>
    <div class="oferta-meta"><span>${escapar(o.fuenteNombre || dominio(o.url))}</span><span>·</span><span>${escapar(Number.isFinite(Date.parse(o.fecha)) ? cuando(Date.parse(o.fecha)) : `vista ${hace(o.vista)}`)}</span></div>
    ${o.resumen ? `<p class="oferta-resumen">${escapar(o.resumen.slice(0, 220))}${o.resumen.length > 220 ? "…" : ""}</p>` : ""}
    ${m.nota ? `<p class="oferta-nota">✎ ${escapar(m.nota)}</p>` : ""}
    <div class="oferta-pie">
      <div class="etiquetas">${estado}${cierre}${areas}</div>
      <div class="oferta-acciones">
        <button type="button" class="mv-presiona boton boton-chico" data-marcar="guardada" aria-pressed="${m.estado === "guardada" || m.estado === "interesa"}" title="Guardar">${m.estado === "guardada" || m.estado === "interesa" ? "★ Guardada" : "☆ Guardar"}</button>
        <button type="button" class="mv-presiona boton boton-chico" data-detalle-oferta title="Estado, cierre y nota">Más…</button>
        ${m.estado !== "descartada" ? `<button type="button" class="mv-presiona boton boton-chico fantasma" data-marcar="descartada" title="Descartar">✕</button>` : ""}
      </div>
    </div>
  </article>`;
}

function marcar(id, cambios) {
  const m = { ...marcaDe(id), ...cambios, vista: true };
  for (const k of Object.keys(m)) if (m[k] === "" || m[k] == null) delete m[k];
  datos.marcas[id] = m;
  guardar();
  pintar();
}

$("#vista-radar").addEventListener("click", (e) => {
  if (e.target.closest("#boton-buscar-vacio")) { buscarAhora(); return; }
  const c = e.target.closest("[data-area],[data-grupo]");
  if (c) {
    if (c.dataset.area) { filtroArea = c.dataset.area; guardarPreferencia("filtroArea", filtroArea); }
    else { filtroGrupo = c.dataset.grupo; guardarPreferencia("filtroGrupo", filtroGrupo); }
    listaViva($("#lista-ofertas"), pintarRadar);
    return;
  }
  const art = e.target.closest("[data-oferta]");
  if (!art) return;
  const id = art.dataset.oferta;
  const b = e.target.closest("[data-marcar]");
  if (b) {
    const actual = marcaDe(id).estado;
    const nuevo = b.dataset.marcar;
    listaViva($("#lista-ofertas"), () => marcar(id, { estado: nuevo === "guardada" && (actual === "guardada" || actual === "interesa") ? "" : nuevo }));
    if (nuevo === "descartada") mostrarToast("Descartada · la ves en «Mostrar: Descartadas»");
    return;
  }
  if (e.target.closest("[data-detalle-oferta]")) { abrirOferta(id); return; }
  if (e.target.closest(".oferta-titulo") && esNueva({ id, ...datos.ofertas[id] })) {
    // Abrir el enlace la marca como vista (sin estado).
    datos.marcas[id] = { ...marcaDe(id), vista: true };
    guardar();
    setTimeout(pintar, 300);
  }
});
$("#filtro-estado").addEventListener("change", (e) => { filtroEstado = e.target.value; guardarPreferencia("filtroEstado", filtroEstado); listaViva($("#lista-ofertas"), pintarRadar); });
$("#boton-marcar-vistas").addEventListener("click", () => {
  for (const o of ofertas().filter(esNueva)) datos.marcas[o.id] = { ...marcaDe(o.id), vista: true };
  guardar();
  listaViva($("#lista-ofertas"), pintar);
});

let ofertaAbierta = null;
function abrirOferta(id) {
  const o = datos.ofertas[id];
  if (!o) return;
  ofertaAbierta = id;
  const m = marcaDe(id);
  $("#cuerpo-oferta").innerHTML = `
    <h2 class="titulo-dialogo">${escapar(o.titulo)}</h2>
    <p class="sutil">${escapar(o.fuenteNombre || "")} · <a href="${escapar(o.url)}" target="_blank" rel="noopener">${escapar(dominio(o.url))} ↗</a></p>
    ${o.resumen ? `<p>${escapar(o.resumen)}</p>` : ""}
    <div class="campo"><span>Estado</span>
      <div class="segmentado ancho" id="estado-oferta">
        <button type="button" data-estado="" aria-pressed="${!m.estado}">Sin marcar</button>
        ${Object.entries(ESTADOS_OFERTA).map(([k, v]) => `<button type="button" data-estado="${k}" aria-pressed="${m.estado === k}">${v.nombre}</button>`).join("")}
      </div></div>
    <label class="campo"><span>Fecha de cierre <span class="sutil">(te la recuerdo por ntfy)</span></span><input type="date" name="cierre" value="${escapar(m.cierre || "")}"></label>
    <label class="campo"><span>Nota</span><textarea name="nota" rows="3" maxlength="600">${escapar(m.nota || "")}</textarea></label>`;
  $("#dialogo-oferta").showModal();
}
$("#cuerpo-oferta").addEventListener("click", (e) => {
  const b = e.target.closest("[data-estado]");
  if (!b) return;
  for (const x of $$("#estado-oferta [data-estado]")) x.setAttribute("aria-pressed", String(x === b));
});
$("#form-oferta").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!ofertaAbierta) return;
  const f = e.target;
  const estado = $("#estado-oferta [aria-pressed=true]")?.dataset.estado || "";
  marcar(ofertaAbierta, { estado, cierre: f.cierre.value, nota: f.nota.value.trim() });
  $("#dialogo-oferta").close();
});

function pintarPortales() {
  const b = (datos.ajustes.busquedas || []).filter(Boolean);
  $("#lista-portales").innerHTML = b.length
    ? b.map((q) => `<div class="portal-fila"><b>${escapar(q)}</b><span class="portal-enlaces">${busquedasPortales(q)
      .map((p) => `<a href="${escapar(p.url)}" target="_blank" rel="noopener">${escapar(p.nombre)}</a>`).join("")}</span></div>`).join("")
    : `<p class="vacio">Agrega búsquedas en Ajustes → Radar.</p>`;
}

function pintarEstadoFuentes() {
  const fuentes = datos.ajustes.fuentes.filter((f) => f.activo !== false);
  const con = fuentes.map((f) => ({ f, e: datos.fuentesEstado[f.id] })).filter((x) => x.e?.error);
  $("#estado-fuentes").innerHTML = con.length
    ? `<div class="aviso alerta"><p><b>${con.length === 1 ? "Una fuente tiene" : `${con.length} fuentes tienen`} problemas:</b> ${con.map((x) => `${escapar(x.f.nombre)} (${escapar(x.e.error)})`).join("; ")}.</p>
      <button type="button" class="mv-presiona boton" data-accion-app="ajustes-fuentes">Ver fuentes</button></div>`
    : "";
}

// ---------- Ruta ----------
const propios = () => Object.entries(datos.propios).map(([id, p]) => ({ id, propio: true, ...p }));
const siguiendo = (id) => datos.seguimiento[id]?.siguiendo !== false;
const becas = () => [...BECAS, ...propios().filter((p) => p.tipo === "beca")];
const programas = () => [...PROGRAMAS, ...propios().filter((p) => p.tipo === "programa")];
const otrasFechas = () => propios().filter((p) => p.tipo === "fecha");
const todosLosItems = () => [...becas(), ...programas(), ...otrasFechas()];
let filtroProgramas = preferencia("filtroProgramas", "todas");

function proximasFechas() {
  return fechasSeguidas({
    becas: becas(), programas: programas(), propios: otrasFechas(), seguimiento: datos.seguimiento,
    ofertas: ofertas(), marcas: datos.marcas,
  }).map((f) => ({ ...f, dias: diasHasta(f.fecha) })).filter((f) => f.dias >= 0);
}

function progresoDocs(item) {
  const ids = item.documentos || [];
  const listos = ids.filter((d) => datos.documentos[d]?.estado === "listo").length;
  return { listos, total: ids.length };
}

function pintarRuta() {
  const proximas = proximasFechas();
  const p = proximas[0];
  $("#proxima").innerHTML = p
    ? `<div class="tarjeta destacada proxima-tarjeta">
        <span class="sutil">Lo próximo</span>
        <div class="proxima-dias"><b>${p.dias === 0 ? "Hoy" : p.dias === 1 ? "Mañana" : p.dias}</b>${p.dias > 1 ? "<span>días</span>" : ""}</div>
        <p class="proxima-que"><b>${escapar(p.etiqueta)}</b><br>${escapar(p.nombre)} · ${escapar(fechaCorta(p.fecha, { largo: true }))}</p>
      </div>`
    : `<div class="tarjeta destacada"><p>No sigues ninguna fecha próxima. Toca una beca o maestría para seguirla, o agrega la tuya.</p></div>`;

  $("#linea-fechas").innerHTML = proximas.slice(0, 8).map((f) => `<li class="${f.dias <= 14 ? "pronto" : ""} mv-presiona" data-item="${escapar(f.item)}">
      <span class="lf-fecha">${escapar(fechaCorta(f.fecha))}</span>
      <span class="lf-que"><b>${escapar(f.etiqueta)}</b> · ${escapar(f.nombre)}</span>
      <span class="lf-dias">${escapar(textoDias(f.dias))}</span></li>`).join("")
    || `<li class="vacio">Sin fechas próximas.</li>`;

  $("#lista-becas").innerHTML = becas().map(tarjetaItem).join("");
  const areasProg = { todas: "Todas", forense: "Forense", datos: "Datos / CBS", clinica: "Clínica" };
  $("#filtro-programas").innerHTML = Object.entries(areasProg).map(([k, n]) => chip("prog", k, n, filtroProgramas === k)).join("");
  const progs = programas().filter((x) => filtroProgramas === "todas" || x.area === filtroProgramas);
  $("#lista-programas").innerHTML = progs.map(tarjetaItem).join("") || `<p class="vacio">Nada en esta área. Agrega una maestría con «+ Agregar».</p>`;
  const otras = otrasFechas();
  if (otras.length) $("#lista-programas").insertAdjacentHTML("beforeend", `<h2 class="subtitulo-seccion">Otras fechas tuyas</h2>${otras.map(tarjetaItem).join("")}`);
}

function siguienteFecha(item) {
  const futuras = (item.fechas || []).filter((f) => f.fecha && diasHasta(f.fecha) >= 0).sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (futuras[0]) return { ...futuras[0], dias: diasHasta(futuras[0].fecha) };
  const anunciar = (item.fechas || []).find((f) => !f.fecha);
  return anunciar ? { ...anunciar, dias: null } : null;
}

function tarjetaItem(x) {
  const sig = siguienteFecha(x);
  const pr = progresoDocs(x);
  const pag = datos.paginas[x.id];
  const cambio = pag?.cambioEn && pag.cambioEn > (datos.seguimiento[x.id]?.vistoCambio || 0);
  const seg = siguiendo(x.id);
  return `<button type="button" class="tarjeta item mv-vivo ${aparece()} ${seg ? "" : "no-seguido"}" data-item="${escapar(x.id)}" data-mv-id="${escapar(x.id)}">
    <div class="item-cabeza">
      <span class="item-nombre">${escapar(x.nombre)}</span>
      ${cambio ? `<span class="etiqueta urgente" title="La página oficial cambió">Página cambió</span>` : ""}
      ${!seg ? `<span class="etiqueta">No la sigues</span>` : ""}
    </div>
    <div class="item-meta">${escapar([x.entidad || x.universidad, x.destino || x.pais].filter(Boolean).join(" · "))}${x.propio ? " · agregada por ti" : ""}</div>
    <div class="item-pie">
      ${sig ? `<span class="item-fecha ${sig.dias != null && sig.dias <= 14 ? "pronto" : ""}">${escapar(sig.etiqueta)}: <b>${sig.fecha ? `${escapar(fechaCorta(sig.fecha))} · ${escapar(textoDias(sig.dias))}` : escapar(sig.estado || "por anunciar")}</b></span>` : `<span class="item-fecha sutil">Sin fechas próximas</span>`}
      ${pr.total ? `<span class="item-docs" title="Documentos listos">${pr.listos}/${pr.total} docs</span>` : ""}
    </div>
  </button>`;
}

$("#vista-ruta").addEventListener("click", (e) => {
  const c = e.target.closest("[data-prog]");
  if (c) { filtroProgramas = c.dataset.prog; guardarPreferencia("filtroProgramas", filtroProgramas); listaViva($("#lista-programas"), pintarRuta); return; }
  const it = e.target.closest("[data-item]");
  if (it) {
    if (datos.ofertas[it.dataset.item]) { abrirOferta(it.dataset.item); return; }
    abrirItem(it.dataset.item);
  }
});
$("#boton-nuevo-propio").addEventListener("click", () => abrirPropio(null));

let itemAbierto = null;
function abrirItem(id) {
  if (!todosLosItems().some((x) => x.id === id)) return;
  itemAbierto = id;
  // Abrir el detalle deja visto el aviso de «la página cambió».
  const pag = datos.paginas[id];
  if (pag?.cambioEn && pag.cambioEn > (datos.seguimiento[id]?.vistoCambio || 0)) {
    datos.seguimiento[id] = { ...(datos.seguimiento[id] || {}), vistoCambio: Date.now() };
    guardar();
  }
  pintarItem(id);
  $("#dialogo-item").showModal();
  pintarRuta();
}

const ESTADO_DOC = {
  falta: { nombre: "Falta", siguiente: "proceso" },
  proceso: { nombre: "En proceso", siguiente: "listo" },
  listo: { nombre: "Listo", siguiente: "falta" },
};
const estadoDoc = (id) => datos.documentos[id]?.estado || "falta";

function pintarItem(id) {
  const x = todosLosItems().find((i) => i.id === id);
  if (!x) { $("#dialogo-item").close(); return; }
  const pag = datos.paginas[id];
  const fechas = (x.fechas || []).map((f) => {
    const d = f.fecha ? diasHasta(f.fecha) : null;
    return `<li class="${d != null && d < 0 ? "pasada" : d != null && d <= 14 ? "pronto" : ""}">
      <span class="lf-fecha">${f.fecha ? escapar(fechaCorta(f.fecha)) : "—"}</span>
      <span class="lf-que">${escapar(f.etiqueta)}</span>
      <span class="lf-dias">${f.fecha ? escapar(textoDias(d)) : escapar(f.estado || "por anunciar")}</span></li>`;
  }).join("");
  const docs = (x.documentos || []).map((d) => {
    const doc = DOCUMENTOS.find((z) => z.id === d);
    const e = estadoDoc(d);
    return `<li><button type="button" class="doc-estado" data-doc="${d}" data-estado-doc="${e}">${ESTADO_DOC[e].nombre}</button> ${escapar(doc?.nombre || d)}</li>`;
  }).join("");
  const datosClave = [
    x.para && ["Para", x.para], x.destino && ["Destino", x.destino], x.pais && ["País", x.pais], x.idioma && ["Idioma", x.idioma],
    x.duracion && ["Duración", x.duracion], x.costo && ["Costo", x.costo],
  ].filter(Boolean);
  $("#cuerpo-item").innerHTML = `
    <h2 class="titulo-dialogo">${escapar(x.nombre)}</h2>
    <p class="sutil">${escapar(x.entidad || x.universidad || "")}${x.enlace ? ` · <a href="${escapar(x.enlace)}" target="_blank" rel="noopener">página oficial ↗</a>` : ""}</p>
    ${pag?.cambioEn ? `<div class="aviso alerta"><p>La página oficial cambió ${escapar(hace(pag.cambioEn))}. Ábrela y revisa si movieron las fechas${x.propio ? "; puedes corregirlas con «Editar»" : ""}.</p></div>` : ""}
    ${pag?.error ? `<p class="ayuda">El revisor no pudo mirar la página: ${escapar(pag.error)}</p>` : ""}
    ${datosClave.length ? `<dl class="datos-clave">${datosClave.map(([k, v]) => `<dt>${k}</dt><dd>${escapar(v)}</dd>`).join("")}</dl>` : ""}
    ${fechas ? `<h3>Fechas</h3><ol class="linea-fechas">${fechas}</ol>` : ""}
    <p class="ayuda">${x.propio ? "Fechas que escribiste tú." : x.consultado ? `Consultado en la página oficial el ${escapar(fechaCorta(x.consultado, { largo: true }))}.` : "Aún sin confirmar en la página oficial."}</p>
    ${x.requisitos?.length ? `<h3>Requisitos</h3><ul class="requisitos">${x.requisitos.map((r) => `<li>${escapar(r)}</li>`).join("")}</ul>` : ""}
    ${docs ? `<h3>Documentos <span class="sutil">${progresoDocs(x).listos}/${progresoDocs(x).total} listos</span></h3><ul class="docs-item">${docs}</ul>` : ""}
    ${x.notas ? `<p class="ayuda">${escapar(x.notas)}</p>` : ""}
    <label class="casilla"><input type="checkbox" id="seguir-item" ${siguiendo(id) ? "checked" : ""}> Seguir sus fechas (recordatorios por ntfy y aviso si cambia la página)</label>`;
  $("#pie-item").innerHTML = `${x.propio ? `<button type="button" class="mv-presiona boton" id="boton-editar-propio">Editar</button>` : ""}<span class="espaciador"></span><button type="button" class="mv-presiona boton primario" data-cerrar>Listo</button>`;
}

$("#dialogo-item").addEventListener("click", (e) => {
  const d = e.target.closest("[data-doc]");
  if (d) { ciclarDoc(d.dataset.doc); return; }
  if (e.target.closest("#boton-editar-propio")) { $("#dialogo-item").close(); abrirPropio(itemAbierto); }
});
$("#dialogo-item").addEventListener("change", (e) => {
  if (e.target.id !== "seguir-item" || !itemAbierto) return;
  datos.seguimiento[itemAbierto] = { ...(datos.seguimiento[itemAbierto] || {}), siguiendo: e.target.checked };
  guardar();
  pintarRuta();
});

function ciclarDoc(id) {
  const e = ESTADO_DOC[estadoDoc(id)].siguiente;
  datos.documentos[id] = { ...(datos.documentos[id] || {}), estado: e, t: Date.now() };
  guardar();
  pintar();
}

// --- agregar / editar algo propio ---
let propioEditando = null;
let tipoPropio = "programa";
function filaFecha(f = {}) {
  return `<div class="fila-fecha"><input type="text" class="etiqueta-fecha" placeholder="Qué pasa (p. ej. Cierre)" value="${escapar(f.etiqueta || "")}" maxlength="80">
    <input type="date" class="valor-fecha" value="${escapar(f.fecha || "")}"><button type="button" class="mv-presiona boton boton-chico fantasma" data-quitar-fecha title="Quitar">✕</button></div>`;
}
function abrirPropio(id) {
  const p = id ? datos.propios[id] : null;
  propioEditando = id;
  tipoPropio = p?.tipo || "programa";
  const f = $("#form-propio");
  f.reset();
  $("#titulo-propio").textContent = p ? "Editar" : "Agregar a tu ruta";
  f.nombre.value = p?.nombre || "";
  f.entidad.value = p?.entidad || p?.universidad || "";
  f.area.value = p?.area || "forense";
  f.enlace.value = p?.enlace || "";
  f.requisitos.value = (p?.requisitos || []).join("\n");
  const fechas = p?.fechas?.length ? p.fechas : [{ etiqueta: "Cierre de inscripciones" }];
  $("#fechas-propio").innerHTML = fechas.map(filaFecha).join("");
  const docs = new Set(p?.documentos || []);
  $("#docs-propio").innerHTML = DOCUMENTOS.map((d) => `<button type="button" class="chip" data-doc-propio="${d.id}" aria-pressed="${docs.has(d.id)}">${escapar(d.nombre.split(" (")[0])}</button>`).join("");
  $("#boton-borrar-propio").classList.toggle("oculto", !p);
  $("#error-propio").textContent = "";
  pintarTipoPropio();
  $("#dialogo-propio").showModal();
}
function pintarTipoPropio() {
  for (const b of $$("#tipo-propio [data-tipo]")) b.setAttribute("aria-pressed", String(b.dataset.tipo === tipoPropio));
  $("#form-propio").area.closest(".campo").classList.toggle("oculto", tipoPropio !== "programa");
}
$("#tipo-propio").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tipo]");
  if (b) { tipoPropio = b.dataset.tipo; pintarTipoPropio(); }
});
$("#boton-mas-fecha").addEventListener("click", () => $("#fechas-propio").insertAdjacentHTML("beforeend", filaFecha()));
$("#form-propio").addEventListener("click", (e) => {
  const q = e.target.closest("[data-quitar-fecha]");
  if (q) { q.closest(".fila-fecha").remove(); return; }
  const d = e.target.closest("[data-doc-propio]");
  if (d) d.setAttribute("aria-pressed", String(d.getAttribute("aria-pressed") !== "true"));
});
$("#form-propio").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  const enlace = f.enlace.value.trim();
  if (enlace && !/^https?:\/\//i.test(enlace)) { $("#error-propio").textContent = "El enlace debe empezar con https://"; return; }
  const fechas = $$("#fechas-propio .fila-fecha").map((r) => ({
    etiqueta: $(".etiqueta-fecha", r).value.trim() || "Fecha", fecha: $(".valor-fecha", r).value || null,
    tipo: /cierr|plazo|límite|limite/i.test($(".etiqueta-fecha", r).value) ? "cierre" : "otra",
  })).filter((x) => x.fecha || x.etiqueta !== "Fecha").map((x) => (x.fecha ? x : { ...x, estado: "por confirmar" }));
  const id = propioEditando || `p-${nuevoId()}`;
  datos.propios[id] = {
    tipo: tipoPropio, nombre: f.nombre.value.trim(), entidad: f.entidad.value.trim(),
    area: tipoPropio === "programa" ? f.area.value : null, enlace: enlace || null, fechas,
    requisitos: f.requisitos.value.split("\n").map((l) => l.trim()).filter(Boolean),
    documentos: $$("#docs-propio [aria-pressed=true]").map((b) => b.dataset.docPropio),
  };
  guardar();
  $("#dialogo-propio").close();
  pintar();
  mostrarToast(propioEditando ? "Guardado" : "Agregado a tu ruta");
});
$("#boton-borrar-propio").addEventListener("click", () => {
  if (!propioEditando || !confirm("¿Borrar esto de tu ruta?")) return;
  delete datos.propios[propioEditando];
  delete datos.seguimiento[propioEditando];
  guardar();
  $("#dialogo-propio").close();
  pintar();
});

// ---------- Documentos ----------
function pintarDocumentos() {
  const items = todosLosItems().filter((x) => siguiendo(x.id) && x.documentos?.length);
  const usados = DOCUMENTOS.filter((d) => items.some((x) => x.documentos.includes(d.id)));
  const listos = usados.filter((d) => estadoDoc(d.id) === "listo").length;
  $("#resumen-docs").textContent = usados.length ? `${listos} de ${usados.length} listos para las postulaciones que sigues` : "";
  $("#lista-docs").innerHTML = usados.map((d) => {
    const quien = items.filter((x) => x.documentos.includes(d.id));
    const e = estadoDoc(d.id);
    return `<div class="doc-fila ${aparece()}" data-mv-id="${d.id}">
      <button type="button" class="doc-estado mv-presiona" data-doc="${d.id}" data-estado-doc="${e}">${ESTADO_DOC[e].nombre}</button>
      <div class="doc-texto"><b>${escapar(d.nombre)}</b><span class="sutil">${quien.map((x) => escapar(x.nombre.replace(/\s*\(.*\)$/, ""))).join(" · ")}</span></div>
    </div>`;
  }).join("") || `<p class="vacio">Sigue alguna beca o maestría para ver aquí lo que pide.</p>`;
}
$("#lista-docs").addEventListener("click", (e) => {
  const d = e.target.closest("[data-doc]");
  if (d) ciclarDoc(d.dataset.doc);
});

// ---------- sincronización ----------
const TEXTO_SYNC = {
  [ESTADOS.SIN_CONFIGURAR]: "Sin conectar",
  [ESTADOS.BLOQUEADO]: "Falta contraseña",
  [ESTADOS.SINCRONIZADO]: "Sincronizado",
  [ESTADOS.PENDIENTE]: "Guardando…",
  [ESTADOS.SINCRONIZANDO]: "Sincronizando…",
  [ESTADOS.ERROR]: "Error",
  [ESTADOS.SIN_CONEXION]: "Sin conexión",
};

function pintarEstadoSync(e, mensaje) {
  const b = $("#boton-sync");
  if (e === ESTADOS.SINCRONIZADO && b.dataset.estado !== e) dibujarCheck(b);
  b.dataset.estado = e;
  $(".texto", b).textContent = TEXTO_SYNC[e] || e;
  b.title = mensaje || TEXTO_SYNC[e] || "";
  const avisos = $("#avisos");
  if (e === ESTADOS.ERROR) {
    avisos.innerHTML = `<div class="aviso alerta"><p><b>No se pudo sincronizar.</b> ${escapar(mensaje)}</p>
      <button class="mv-presiona boton" data-accion-app="reintentar">Reintentar</button></div>`;
  } else if (e === ESTADOS.BLOQUEADO) {
    avisos.innerHTML = `<div class="aviso alerta"><p>${escapar(mensaje || "Escribe tu contraseña de cifrado para sincronizar en este dispositivo.")}</p>
      <button class="mv-presiona boton primario" data-accion-app="desbloquear">Escribir contraseña</button></div>`;
  } else if (e === ESTADOS.SIN_CONFIGURAR) {
    avisos.innerHTML = `<div class="aviso"><p>La Ruta y los Documentos ya funcionan aquí. Para que el radar busque solo cada mañana y te avise al celular, conecta tu repo privado <b>rumbo-datos</b>.</p>
      <button class="mv-presiona boton primario" data-accion-app="conectar">Conectar</button></div>`;
  } else avisos.innerHTML = "";
  if ($("#dialogo-ajustes").open) { pintarAjustesSync(); pintarAjustesRevisor(); }
  pintarRevisor();
}

// Al quedar sincronizado, el check se dibuja (una vez por cambio de estado).
function dibujarCheck(boton) {
  const svg = $(".check-sync", boton);
  if (svg) svg.innerHTML = `<path class="mv-trazo" pathLength="1" d="M3.5 8.5l3 3 6-6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
}

let temporizadorToast;
function mostrarToast(texto, { largo = false } = {}) {
  document.querySelector(".toast")?.remove();
  const t = document.createElement("div");
  t.className = "toast mv-aviso";
  t.setAttribute("role", "status");
  t.innerHTML = `<span>${escapar(texto)}</span>`;
  (document.querySelector("dialog[open]") || document.body).append(t);
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => (mov() ? mov().quitar(t) : t.remove()), largo ? 7000 : 3500);
}

// ---------- clics generales ----------
document.addEventListener("click", (e) => {
  if (e.target.closest("#boton-buscar")) { buscarAhora(); return; }
  const b = e.target.closest("[data-accion-app]");
  if (b) {
    switch (b.dataset.accionApp) {
      case "conectar": abrirConectar(); break;
      case "desbloquear": case "reintentar": case "sincronizar-ya": sync.sincronizar({ interactivo: true }); break;
      case "resumen-ya": buscarAhora({ resumen: true }); break;
      case "ajustes-ntfy": abrirAjustes().then(() => $("#form-ntfy").scrollIntoView({ block: "start" })); break;
      case "ajustes-fuentes": abrirAjustes().then(() => $("#lista-fuentes").scrollIntoView({ block: "start" })); break;
      case "olvidar-clave":
        if (confirm("¿Olvidar la contraseña en este dispositivo? Se pedirá otra vez al sincronizar.")) sync.olvidarContrasena();
        break;
      case "desconectar":
        if (confirm("¿Desconectar este dispositivo de GitHub? Tus datos siguen en GitHub y el revisor sigue buscando; solo este dispositivo deja de sincronizar.")) sync.desconectar();
        break;
    }
  }
  if (e.target.matches("[data-cerrar]")) e.target.closest("dialog").close();
});

document.querySelectorAll("dialog").forEach((d) =>
  d.addEventListener("click", (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
  })
);

// ---------- ajustes ----------
$("#boton-ajustes").addEventListener("click", abrirAjustes);
$("#boton-sync").addEventListener("click", () => {
  if (sync.estado === ESTADOS.SIN_CONFIGURAR) abrirConectar();
  else sync.sincronizar({ interactivo: true });
});

async function abrirAjustes() {
  $("#version").textContent = VERSION;
  pintarAjustesApariencia();
  pintarAjustesRadar();
  pintarAjustesFuentes();
  pintarAjustesNtfy();
  pintarAjustesRevisor();
  pintarAjustesSync();
  if (!$("#dialogo-ajustes").open) $("#dialogo-ajustes").showModal();
}

function pintarAjustesApariencia() {
  for (const b of $("#opciones-tema").children) b.setAttribute("aria-pressed", String(b.dataset.tema === temaDispositivo()));
  const ap = window.Apariencia;
  $("#seccion-tono").classList.toggle("oculto", !ap || datos.ajustes.estilo !== "sobrio");
  $("#opciones-movimiento").closest(".ajustes-seccion").classList.toggle("oculto", !ap);
  if (ap) {
    ap.pintarTonos($("#opciones-tono"), () => aplicarApariencia());
    ap.pintarMovimiento($("#opciones-movimiento"));
  }
  $("#opciones-estilo").innerHTML = ESTILOS.map((x) => `<button type="button" class="estilo-opcion mv-presiona" data-estilo="${x.id}" aria-pressed="${x.id === datos.ajustes.estilo}">
    <span class="mini" style="background:${x.muestra[0]}" aria-hidden="true"><i style="background:${x.muestra[1]}"></i><i style="background:${x.muestra[2]}"></i><i style="background:${x.muestra[3]}"></i></span>
    <span class="nombre-estilo" style="font-family:${x.letra};font-weight:${x.peso}">${x.nombre}</span></button>`).join("");
}
$("#opciones-tema").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tema]");
  if (!b) return;
  try { localStorage.setItem(K_TEMA, b.dataset.tema); } catch {}
  cambiarTema(e, aplicarApariencia);
  pintarAjustesApariencia();
});
$("#opciones-estilo").addEventListener("click", (e) => {
  const b = e.target.closest("[data-estilo]");
  if (!b) return;
  datos.ajustes.estilo = b.dataset.estilo;
  cambiarTema(e, aplicarApariencia);
  pintarAjustesApariencia();
  guardar();
});

// --- radar: áreas, búsquedas, día del resumen, recordatorios ---
function pintarAjustesRadar() {
  const a = datos.ajustes;
  $("#ajustes-areas").innerHTML = Object.entries(AREAS).map(([id, ar]) => {
    const conf = a.areas[id] || {};
    const palabras = Array.isArray(conf.palabras) && conf.palabras.length ? conf.palabras : ar.palabras;
    return `<div class="area-ajuste" data-area-ajuste="${id}">
      <label class="casilla"><input type="checkbox" data-area-activa ${conf.activo === false ? "" : "checked"}> <b>${escapar(ar.nombre)}</b></label>
      <details><summary class="sutil">Palabras que la reconocen (${palabras.length})</summary>
        <textarea data-area-palabras rows="2" spellcheck="false">${escapar(palabras.join(", "))}</textarea>
        <button type="button" class="enlace" data-area-restaurar>Volver a las de fábrica</button></details>
    </div>`;
  }).join("");
  const f = $("#form-radar");
  f.busquedas.value = (a.busquedas || []).join("\n");
  f.diaResumen.value = String(a.diaResumen);
  f.recordatorios.value = (a.recordatorios || []).join(", ");
}
let temporizadorRadar;
function leerAjustesRadar() {
  const a = datos.ajustes;
  for (const caja of $$("#ajustes-areas [data-area-ajuste]")) {
    const id = caja.dataset.areaAjuste;
    const palabras = $("[data-area-palabras]", caja).value.split(/[,\n]/).map((p) => p.trim().toLowerCase()).filter(Boolean);
    const deFabrica = AREAS[id].palabras.join("|") === palabras.join("|");
    const activo = $("[data-area-activa]", caja).checked;
    const conf = {};
    if (!activo) conf.activo = false;
    if (!deFabrica && palabras.length) conf.palabras = palabras;
    if (Object.keys(conf).length) a.areas[id] = conf; else delete a.areas[id];
  }
  const f = $("#form-radar");
  a.busquedas = f.busquedas.value.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 12);
  a.diaResumen = Number(f.diaResumen.value);
  const dias = f.recordatorios.value.split(/[,\s]+/).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 180);
  a.recordatorios = dias.length ? [...new Set(dias)].sort((x, y) => y - x) : RECORDATORIOS_POR_DEFECTO();
}
for (const ev of ["input", "change"]) {
  $("#dialogo-ajustes").addEventListener(ev, (e) => {
    if (!e.target.closest("#form-radar")) return;
    clearTimeout(temporizadorRadar);
    temporizadorRadar = setTimeout(() => { leerAjustesRadar(); guardar(); pintar(); }, 700);
  });
}
$("#form-radar").addEventListener("submit", (e) => e.preventDefault());
$("#ajustes-areas").addEventListener("click", (e) => {
  const b = e.target.closest("[data-area-restaurar]");
  if (!b) return;
  const caja = b.closest("[data-area-ajuste]");
  $("[data-area-palabras]", caja).value = AREAS[caja.dataset.areaAjuste].palabras.join(", ");
  leerAjustesRadar();
  guardar();
  pintarAjustesRadar();
});

// --- fuentes ---
function pintarAjustesFuentes() {
  $("#lista-fuentes").innerHTML = datos.ajustes.fuentes.map((f, i) => {
    const e = datos.fuentesEstado[f.id];
    const estado = f.activo === false ? "En pausa" : e?.error ? `Problema: ${e.error}` : e?.leidaEn ? `Leída ${hace(e.leidaEn)}${e.total != null ? ` · ${e.total} enlaces` : ""}` : "Aún no se ha leído";
    return `<div class="fuente-fila" data-fuente="${i}">
      <div class="fuente-texto"><b>${escapar(f.nombre)}</b> <span class="etiqueta">${escapar(GRUPOS[f.grupo] || f.grupo)}</span>
        <span class="sutil">${escapar(f.tipo === "rss" ? "RSS" : "Página")} · <a href="${escapar(f.url)}" target="_blank" rel="noopener">${escapar(dominio(f.url))}</a>${f.filtro ? ` · filtro «${escapar(f.filtro)}»` : ""}</span>
        <span class="sutil ${e?.error ? "texto-alerta" : ""}">${escapar(estado)}</span></div>
      <div class="fuente-botones">
        <button type="button" class="mv-presiona boton boton-chico" data-fuente-pausa>${f.activo === false ? "Reanudar" : "Pausar"}</button>
        <button type="button" class="mv-presiona boton boton-chico fantasma" data-fuente-quitar title="Quitar">✕</button>
      </div></div>`;
  }).join("") || `<p class="vacio">Sin fuentes. <button type="button" class="enlace" id="boton-fuentes-fabrica">Poner las de fábrica</button></p>`;
}
$("#lista-fuentes").addEventListener("click", (e) => {
  if (e.target.closest("#boton-fuentes-fabrica")) { datos.ajustes.fuentes = FUENTES_POR_DEFECTO(); guardar(); pintarAjustesFuentes(); return; }
  const fila = e.target.closest("[data-fuente]");
  if (!fila) return;
  const i = Number(fila.dataset.fuente);
  const f = datos.ajustes.fuentes[i];
  if (e.target.closest("[data-fuente-pausa]")) f.activo = f.activo === false;
  else if (e.target.closest("[data-fuente-quitar]")) {
    if (!confirm(`¿Quitar «${f.nombre}»?`)) return;
    datos.ajustes.fuentes.splice(i, 1);
  } else return;
  guardar();
  pintarAjustesFuentes();
  pintarRadar();
});
$("#form-fuente").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  const url = f.url.value.trim();
  if (!/^https?:\/\//i.test(url)) { mostrarToast("El enlace debe empezar con https://"); return; }
  if (datos.ajustes.fuentes.some((x) => x.url === url)) { mostrarToast("Ya tienes esa fuente."); return; }
  datos.ajustes.fuentes.push({
    id: `f-${nuevoId()}`, nombre: f.nombre.value.trim(), url, tipo: f.tipo.value, grupo: f.grupo.value,
    filtro: f.filtro.value.trim(), exigirArea: f.exigirArea.checked, activo: true,
  });
  guardar();
  f.reset();
  f.closest("details").open = false;
  pintarAjustesFuentes();
  mostrarToast("Fuente agregada · se lee en la próxima búsqueda");
});

// --- ntfy ---
function pintarAjustesNtfy() {
  const f = $("#form-ntfy");
  const a = datos.ajustes;
  f.servidor.value = a.ntfyServidor || "https://ntfy.sh";
  f.tema.value = a.ntfyTema || "";
  f.tema.placeholder = "Toca «Generar mi tema»";
  f.token.value = a.ntfyToken || "";
  $("#boton-generar-tema").textContent = a.ntfyTema ? "Generar un tema nuevo" : "Generar mi tema";
  $("#info-ntfy").textContent = "";
}
let temporizadorNtfy;
$("#form-ntfy").addEventListener("input", () => {
  clearTimeout(temporizadorNtfy);
  temporizadorNtfy = setTimeout(() => {
    const f = $("#form-ntfy");
    datos.ajustes.ntfyServidor = f.servidor.value.trim() || "https://ntfy.sh";
    datos.ajustes.ntfyTema = f.tema.value.trim();
    datos.ajustes.ntfyToken = f.token.value.trim();
    guardar();
    pintarRevisor();
  }, 600);
});
$("#form-ntfy").addEventListener("submit", (e) => e.preventDefault());
$("#boton-generar-tema").addEventListener("click", () => {
  if (datos.ajustes.ntfyTema && !confirm("¿Cambiar de tema? Tendrás que suscribirte al nuevo en el celular.")) return;
  datos.ajustes.ntfyTema = temaAleatorio();
  guardar();
  pintarAjustesNtfy();
  pintarRevisor();
});
$("#boton-copiar-tema").addEventListener("click", async () => {
  const tema = $("#form-ntfy").tema.value.trim();
  if (!tema) return;
  try { await navigator.clipboard.writeText(tema); mostrarToast("Tema copiado"); }
  catch { $("#form-ntfy").tema.select(); }
});
$("#boton-probar-aviso").addEventListener("click", async () => {
  clearTimeout(temporizadorNtfy);
  const f = $("#form-ntfy");
  const servidor = (f.servidor.value.trim() || "https://ntfy.sh").replace(/\/+$/, "");
  const tema = f.tema.value.trim();
  const info = $("#info-ntfy");
  if (!tema) { info.textContent = "Primero genera tu tema."; return; }
  datos.ajustes.ntfyServidor = servidor;
  datos.ajustes.ntfyTema = tema;
  datos.ajustes.ntfyToken = f.token.value.trim();
  guardar();
  info.textContent = "Enviando…";
  try {
    const headers = { "Content-Type": "application/json" };
    if (datos.ajustes.ntfyToken) headers.Authorization = `Bearer ${datos.ajustes.ntfyToken}`;
    const r = await fetch(servidor + "/", {
      method: "POST",
      headers,
      body: JSON.stringify({ topic: tema, title: "Rumbo", message: "¡Listo! Así te llegarán el resumen semanal del radar y los recordatorios de fechas.", tags: ["compass"], priority: 3 }),
    });
    info.textContent = r.ok ? "Enviado. Si no te llegó, revisa que estés suscrito a ese mismo tema y servidor." : `El servidor respondió ${r.status}.${r.status === 401 || r.status === 403 ? " Revisa el token de acceso." : ""}`;
  } catch {
    info.textContent = "No pude conectar con el servidor de ntfy.";
  }
});

// --- revisor ---
function pintarAjustesRevisor() {
  const c = configGithub();
  const t = textoRevisor();
  const dueno = c?.owner || "tu-usuario";
  $("#ajustes-revisor").innerHTML = `
    <p class="info-sync"><span class="revisor-punto en-linea" data-tono="${t.tono}"></span> ${escapar(t.texto)}${rondas.ultima?.url ? ` · <a href="${escapar(rondas.ultima.url)}" target="_blank" rel="noopener">ver en GitHub</a>` : ""}</p>
    <ol class="pasos">
      <li>Abre <a href="https://github.com/${encodeURIComponent(dueno)}/${encodeURIComponent(repoApp())}/settings/secrets/actions" target="_blank" rel="noopener">${escapar(repoApp())} → Settings → Secrets and variables → Actions</a>.</li>
      <li>Crea el secreto <code>RUMBO_TOKEN</code> con el mismo token que pusiste en esta app.</li>
      <li>Crea el secreto <code>RUMBO_CLAVE</code> con tu contraseña de cifrado de Rumbo.</li>
      <li>Vuelve aquí y toca <b>Buscar ahora</b> para probarlo.</li>
    </ol>
    <p class="ayuda">Corre cada mañana a las 7:07 (hora de Bogotá). El registro de cada búsqueda es público, pero solo dice cuántas fuentes leyó y cuántas novedades hubo; tus fuentes, ofertas y fechas van cifradas a rumbo-datos.</p>
    <div class="botones-fila"><button type="button" class="mv-presiona boton" data-accion-app="resumen-ya">Mandarme el resumen ahora</button></div>`;
}

function pintarAjustesSync() {
  const c = sync.config;
  const info = $("#info-sync");
  const botones = $("#botones-sync");
  if (!c) {
    info.textContent = "No está conectada: lo que marcas vive solo en este dispositivo y el revisor no puede buscar por ti.";
    botones.innerHTML = `<button class="mv-presiona boton primario" data-accion-app="conectar">Conectar con GitHub</button>`;
    return;
  }
  const cuandoSync = sync.ultimaSincronizacion ? new Date(sync.ultimaSincronizacion).toLocaleString("es-CO") : "aún no";
  info.innerHTML = `Conectada a <code>${escapar(c.usuario)}/${escapar(c.repo)}</code> · ${escapar(TEXTO_SYNC[sync.estado])} · última sincronización: ${escapar(cuandoSync)}`;
  botones.innerHTML = `
    <button class="mv-presiona boton" data-accion-app="sincronizar-ya">Sincronizar ahora</button>
    ${sync.estado === ESTADOS.BLOQUEADO ? `<button class="mv-presiona boton" data-accion-app="desbloquear">Escribir contraseña</button>` : ""}
    <button class="mv-presiona boton" data-accion-app="conectar">Cambiar conexión</button>
    <button class="mv-presiona boton" data-accion-app="olvidar-clave">Olvidar contraseña aquí</button>
    <button class="mv-presiona boton peligro" data-accion-app="desconectar">Desconectar</button>`;
}

// ---------- conectar / contraseña ----------
function abrirConectar() {
  const f = $("#form-conectar");
  const c = sync.config;
  if (c) { f.usuario.value = c.usuario; f.repo.value = c.repo; }
  $("#error-conectar").textContent = "";
  $("#dialogo-conectar").showModal();
}
$("#form-conectar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const boton = $("#boton-conectar-ok");
  boton.disabled = true;
  boton.textContent = "Probando…";
  $("#error-conectar").textContent = "";
  try {
    $("#dialogo-conectar").close();
    await sync.configurar({ usuario: f.usuario.value, repo: f.repo.value, token: f.token.value });
    f.token.value = "";
    if (sync.estado === ESTADOS.SINCRONIZADO) mostrarToast("Conectado con GitHub");
    consultarRondas();
  } catch (err) {
    $("#error-conectar").textContent = err.message || String(err);
    $("#dialogo-conectar").showModal();
  } finally {
    boton.disabled = false;
    boton.textContent = "Conectar";
  }
});

function pedirContrasena({ isNew }) {
  return new Promise((resolver) => {
    const dlg = $("#dialogo-desbloquear");
    const f = $("#form-desbloquear");
    f.reset();
    $("#titulo-contrasena").textContent = isNew ? "Crea una contraseña de cifrado" : "Escribe tu contraseña de cifrado";
    $("#texto-contrasena").textContent = isNew
      ? "Cifra tus datos antes de subirlos a GitHub. Usa una solo para Rumbo: también la vas a poner como secreto del revisor. Si la pierdes, no se puede recuperar."
      : "Es la contraseña con la que cifraste Rumbo en tu otro dispositivo.";
    $("#repetir-contrasena").classList.toggle("oculto", !isNew);
    f.repetir.required = !!isNew;
    $("#error-desbloquear").textContent = "";
    const terminar = (valor) => {
      f.removeEventListener("submit", enviar);
      dlg.removeEventListener("close", cerrar);
      if (dlg.open) dlg.close();
      resolver(valor);
    };
    const enviar = (e) => {
      e.preventDefault();
      if (isNew && f.contrasena.value.length < 8) { $("#error-desbloquear").textContent = "Usa al menos 8 caracteres."; return; }
      if (isNew && f.contrasena.value !== f.repetir.value) { $("#error-desbloquear").textContent = "Las contraseñas no coinciden."; return; }
      terminar(f.contrasena.value);
    };
    const cerrar = () => terminar(null);
    f.addEventListener("submit", enviar);
    dlg.addEventListener("close", cerrar);
    dlg.showModal();
    f.contrasena.focus();
  });
}

// ---------- arranque ----------
aplicarApariencia();
listo = true;
pintar();
pintarEstadoSync(sync.estado, sync.mensaje);
sync.iniciar();
consultarRondas();
window.addEventListener("hashchange", () => { if (vistaDelHash()) irAVista(vistaDelHash()); });

setInterval(() => {
  if (document.visibilityState !== "visible") return;
  consultarRondas();
  if (!pedido) sync.sincronizar();
}, 3 * 60 * 1000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { consultarRondas(); pintar(); } });

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

