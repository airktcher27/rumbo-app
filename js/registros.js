// Cómo se parten los datos de Rumbo en registros para sincronizar (módulo común).
//   ajustes/general        estilo, áreas, fuentes, búsquedas, avisos     → los escribe la app
//   marcas/<idOferta>      lo que decidiste de cada oferta (guardada…)   → los escribe la app
//   seguimiento/<idItem>   qué becas y maestrías sigues                  → los escribe la app
//   documentos/<idDoc>     cómo vas con cada documento                   → los escribe la app
//   propios/<id>           becas, maestrías o fechas que agregaste tú    → los escribe la app
//   ofertas/<id>           lo que encontró el radar                      → los escribe el revisor
//   fuentesEstado/<id>     cuándo se leyó cada fuente y qué ya se vio    → los escribe el revisor
//   paginas/<idItem>       si cambió la página oficial de una beca       → los escribe el revisor
//   avisos/fechas          qué recordatorios de fechas ya se mandaron    → los escribe el revisor
//   revisor/ultimo         la última ronda y el último resumen semanal   → los escribe el revisor
// Al estar separados, la app y el revisor nunca se pisan.

const COLECCIONES_APP = ["marcas", "seguimiento", "documentos", "propios"];
const COLECCIONES_REVISOR = ["ofertas", "fuentesEstado", "paginas"];

export function aRegistros(d) {
  const regs = [{ col: "ajustes", id: "general", ...d.ajustes }];
  for (const col of [...COLECCIONES_APP, ...COLECCIONES_REVISOR]) {
    for (const [id, v] of Object.entries(d[col] || {})) regs.push({ col, id, ...v });
  }
  if (d.avisos) regs.push({ col: "avisos", id: "fechas", ...d.avisos });
  if (d.revisor) regs.push({ col: "revisor", id: "ultimo", ...d.revisor });
  return regs;
}

export const sin = (r) => {
  const { col, id, updatedAt, dev, deleted, ...resto } = r;
  return resto;
};

export function desdeRegistros(regs) {
  const d = { ajustes: {}, avisos: null, revisor: null };
  for (const col of [...COLECCIONES_APP, ...COLECCIONES_REVISOR]) d[col] = {};
  for (const r of regs) {
    if (r.deleted) continue;
    if (r.col === "ajustes" && r.id === "general") d.ajustes = sin(r);
    else if (r.col === "avisos" && r.id === "fechas") d.avisos = sin(r);
    else if (r.col === "revisor" && r.id === "ultimo") d.revisor = sin(r);
    else if (d[r.col] && typeof d[r.col] === "object") d[r.col][r.id] = sin(r);
  }
  return d;
}

export const DEL_REVISOR = [...COLECCIONES_REVISOR, "avisos", "revisor"];
