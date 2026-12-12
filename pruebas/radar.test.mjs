import test from "node:test";
import assert from "node:assert/strict";
import { leerFeed, extraerEnlaces, leerRobots, clasificar, admitir, diasHasta, recordatoriosPendientes, fechasSeguidas, armarResumen, pasaFiltro } from "../js/radar.js";
import { revisarTodo, memoria, huellaPagina } from "../revisor/revisar.mjs";
import { busquedasPortales } from "../js/catalogo.js";

const RSS = `<?xml version="1.0"?><rss><channel><title>x</title>
<item><title><![CDATA[Minciencias abre convocatoria de Jóvenes Investigadores 2027]]></title><link>https://minciencias.gov.co/node/1</link><pubDate>Mon, 07 Dec 2026 10:00:00 GMT</pubDate><description>&lt;p&gt;Becas&lt;/p&gt;</description></item>
<item><title>Noticia sin relación con nada</title><link>https://minciencias.gov.co/node/2</link></item>
</channel></rss>`;

test("lee RSS con CDATA y entidades", () => {
  const it = leerFeed(RSS, "https://minciencias.gov.co/rss.xml");
  assert.equal(it.length, 2);
  assert.match(it[0].titulo, /Jóvenes Investigadores/);
  assert.equal(it[0].url, "https://minciencias.gov.co/node/1");
  assert.ok(it[0].fecha > 0);
});

test("lee Atom", () => {
  const it = leerFeed(`<feed><entry><title>Psicólogo forense en Medellín</title><link href="https://x.co/a"/><updated>2026-12-01T00:00:00Z</updated></entry></feed>`);
  assert.equal(it[0].url, "https://x.co/a");
});

test("extrae enlaces útiles y absolutos", () => {
  const html = `<nav><a href="/">Inicio</a></nav><table><tr><td><a href="/node/9581">Macroproyectos nacionales para el fortalecimiento</a></td></tr>
  <tr><td><a href='/node/9582' >Proyectos para <b>fortalecimiento</b> de capacidades</a></td></tr><tr><a href="javascript:void(0)">Un enlace raro que no sirve</a></tr></table>`;
  const e = extraerEnlaces(html, "https://minciencias.gov.co/convocatorias/todas");
  assert.deepEqual(e.map((x) => x.url), ["https://minciencias.gov.co/node/9581", "https://minciencias.gov.co/node/9582"]);
  assert.ok(pasaFiltro(e[0], "/node/"));
});

test("robots.txt: Disallow, Allow más largo y agente propio", () => {
  const ok = leerRobots("User-agent: *\nDisallow: /admin\nDisallow: /buscar\nAllow: /buscar/publico\n");
  assert.equal(ok("/convocatorias"), true);
  assert.equal(ok("/admin/x"), false);
  assert.equal(ok("/buscar/publico/1"), true);
  const todo = leerRobots("User-agent: *\nDisallow: /\n");
  assert.equal(todo("/x"), false);
  const propio = leerRobots("User-agent: Rumbo\nDisallow: /\n\nUser-agent: *\nAllow: /\n");
  assert.equal(propio("/x"), false);
  assert.equal(leerRobots("")("/x"), true);
});

test("clasifica por área y exige área cuando la fuente lo pide", () => {
  assert.deepEqual(clasificar({ titulo: "Psicólogo para el INPEC – peritaje" }), ["forense"]);
  assert.ok(clasificar({ titulo: "Analista de datos para encuestas de salud mental" }).includes("datos"));
  const f = { exigirArea: true, filtro: "" };
  assert.equal(admitir({ titulo: "Conductor de bus para la ruta 4" }, f, {}), null);
  assert.deepEqual(admitir({ titulo: "Psicólogo(a) para colegio en Bogotá" }, f, {}), []);
});

test("días y recordatorios", () => {
  const ahora = Date.parse("2026-12-12T15:00:00Z");
  assert.equal(diasHasta("2026-12-12", ahora), 0);
  assert.equal(diasHasta("2027-01-11", ahora), 30);
  const fechas = fechasSeguidas({ becas: [{ id: "b", nombre: "Beca", fechas: [{ etiqueta: "Cierre", fecha: "2026-12-19", tipo: "cierre" }, { etiqueta: "x", fecha: null }] }] });
  assert.equal(fechas.length, 1);
  const p = recordatoriosPendientes(fechas, [30, 14, 7, 1], {}, ahora);
  assert.equal(p[0].umbral, 7);
  assert.equal(recordatoriosPendientes(fechas, [30, 14, 7, 1], { [fechas[0].id]: [7] }, ahora).length, 0);
});

test("resumen semanal", () => {
  const r = armarResumen({ ofertas: [{ titulo: "A", areas: ["forense"] }, { titulo: "B", areas: [] }], cambios: [{ nombre: "Fulbright" }] });
  assert.match(r.titulo, /2 novedades/);
  assert.match(r.mensaje, /1 de forense/);
  assert.match(r.mensaje, /Fulbright/);
});

test("búsquedas de portales", () => {
  const b = busquedasPortales("psicólogo forense");
  assert.match(b.find((x) => x.nombre === "Computrabajo").url, /trabajo-de-psicologo-forense$/);
});

test("huella de página ignora horas", () => {
  assert.equal(huellaPagina("<body>Cierre 4 de marzo 10:30</body>").huella, huellaPagina("<body>Cierre 4 de marzo 11:45</body>").huella);
});

// --- revisor completo con red falsa ---
function redFalsa(paginas, envios) {
  return async (url, op = {}) => {
    if (op.method === "POST") { envios.push(JSON.parse(op.body)); return new Response("ok"); }
    const p = paginas[url];
    if (p === undefined) return new Response("no", { status: 404 });
    return new Response(p, { status: 200, headers: { "content-type": url.endsWith(".xml") ? "application/rss+xml; charset=utf-8" : "text/html; charset=utf-8" } });
  };
}

test("revisor: primera lectura no avisa, la segunda trae novedades y respeta robots", async () => {
  const store = memoria();
  await store.putRecords([{ col: "ajustes", id: "general", ntfyTema: "t", diaResumen: 1, fuentes: [
    { id: "rss", nombre: "Feed", url: "https://a.co/feed.xml", tipo: "rss", grupo: "empleo", exigirArea: true, activo: true },
    { id: "bloq", nombre: "Bloqueada", url: "https://b.co/lista", tipo: "enlaces", grupo: "empleo", activo: true },
  ] }]);
  const envios = [];
  const pags = { "https://a.co/feed.xml": RSS, "https://b.co/robots.txt": "User-agent: *\nDisallow: /", "https://b.co/lista": "<a href='/x'>Psicólogo forense en Cali urgente</a>" };
  const martes = Date.parse("2026-12-15T13:00:00Z");
  let r = await revisarTodo({ store, ahora: () => martes, fetchFn: redFalsa(pags, envios), pausa: 0 });
  await store.putRecords(r.cambios);
  assert.equal(r.nuevas, 0);
  let regs = await store.getAllRecords();
  assert.equal(regs.filter((x) => x.col === "ofertas").length, 1); // la de Jóvenes Investigadores (la otra no tiene área)
  assert.match(regs.find((x) => x.col === "fuentesEstado" && x.id === "bloq").error, /robots/);

  pags["https://a.co/feed.xml"] = RSS.replace("</channel>", `<item><title>Psicólogo jurídico para Medicina Legal</title><link>https://a.co/n3</link></item></channel>`);
  r = await revisarTodo({ store, ahora: () => martes + 864e5, fetchFn: redFalsa(pags, envios), pausa: 0 });
  await store.putRecords(r.cambios);
  assert.equal(r.nuevas, 1);
  regs = await store.getAllRecords();
  const nueva = regs.find((x) => x.col === "ofertas" && x.url === "https://a.co/n3");
  assert.deepEqual(nueva.areas, ["forense"]);
  assert.equal(nueva.nueva, true);

  // El lunes llega el resumen semanal, una sola vez.
  const lunes = Date.parse("2026-12-21T13:00:00Z");
  r = await revisarTodo({ store, ahora: () => lunes, fetchFn: redFalsa(pags, envios), pausa: 0 });
  await store.putRecords(r.cambios);
  assert.equal(r.tocaResumen, true);
  assert.ok(envios.some((e) => /Radar semanal · 1 novedad/.test(e.title)));
  r = await revisarTodo({ store, ahora: () => lunes + 3600e3, fetchFn: redFalsa(pags, envios), pausa: 0 });
  assert.equal(r.tocaResumen, false);
});

test("revisor: recordatorio de fecha del catálogo una sola vez", async () => {
  const store = memoria();
  await store.putRecords([{ col: "ajustes", id: "general", ntfyTema: "t", fuentes: [] }]);
  const envios = [];
  const ahora = Date.parse("2027-02-25T13:00:00Z"); // Colfuturo cierra el 4 de marzo: 7 días
  let r = await revisarTodo({ store, ahora: () => ahora, fetchFn: redFalsa({}, envios), pausa: 0 });
  await store.putRecords(r.cambios);
  assert.ok(envios.some((e) => /COLFUTURO/.test(e.title + e.message)));
  const n = envios.length;
  r = await revisarTodo({ store, ahora: () => ahora + 3600e3, fetchFn: redFalsa({}, envios), pausa: 0 });
  assert.equal(envios.length, n);
});

test("robots.txt lento: se reintenta una vez y se guarda el motivo", async () => {
  const { crearPortero } = await import("../revisor/revisar.mjs");
  let pedidos = 0;
  const unaFalla = async () => { pedidos++; if (pedidos === 1) throw new Error("caído"); return new Response("User-agent: *\nDisallow: /privado", { status: 200 }); };
  const p1 = crearPortero({ fetchFn: unaFalla, reintento: 0 });
  assert.equal(await p1("https://sitio.gov.co/convocatorias"), true);
  assert.equal(pedidos, 2);
  const siempre503 = async () => new Response("", { status: 503 });
  const p2 = crearPortero({ fetchFn: siempre503, reintento: 0 });
  assert.equal(await p2("https://otro.gov.co/"), null);
  assert.equal(p2.motivo("https://otro.gov.co/x"), "respondió 503");
});
