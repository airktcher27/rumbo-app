// Rumbo · catálogo de la Ruta (becas y maestrías) y valores por defecto del Radar.
//
// Las fechas se tomaron de las páginas oficiales el día que dice «consultado». Las que la página
// todavía no publica van con estado "por anunciar" y sin fecha: nunca se inventan.
// El revisor vigila cada enlace oficial y te avisa si la página cambia, para que vuelvas a mirar.
// Este archivo lo usan la app y el revisor (no depende del navegador).

export const AREAS = {
  forense: {
    nombre: "Forense",
    palabras: ["forense", "jurídic", "juridic", "judicial", "penitenci", "criminal", "crimin", "medicina legal", "fiscalía", "fiscalia",
      "inpec", "víctima", "victima", "perit", "justicia", "defensoría", "defensoria", "comisaría", "comisaria", "icbf", "cárcel", "carcel"],
  },
  clinica: {
    nombre: "Clínica",
    palabras: ["clínic", "clinic", "psicoterap", "salud mental", "terapeut", "hospital", " ips", "eps ", "consultorio", "psiquiátr",
      "psiquiatr", "atención psicosocial", "psicosocial", "intervención"],
  },
  datos: {
    nombre: "Datos",
    palabras: ["datos", "data", "analista", "estadístic", "estadistic", "python", "ciencia del comportamiento", "comportamental",
      "machine learning", "encuesta", "psicometr", "computacional", "analítica", "analitica"],
  },
  investigacion: {
    nombre: "Investigación",
    palabras: ["jóvenes investigadores", "jovenes investigadores", "joven investigador", "semillero", "formación de alto nivel",
      "doctorado", "maestría", "maestria", "beca", "talento"],
  },
};

// Grupos de fuentes, para filtrar en el Radar.
export const GRUPOS = {
  empleo: "Empleo",
  concurso: "Concursos públicos",
  investigacion: "Investigación",
};

// Fuentes que se pueden leer de forma automática (RSS o páginas públicas del Estado).
// tipo "rss": un feed. tipo "enlaces": una página; lo nuevo es cada enlace que no estaba antes.
// exigirArea: solo entra lo que coincide con alguna de tus áreas o con «psicolog».
export const FUENTES_POR_DEFECTO = () => [
  { id: "minciencias", nombre: "Minciencias · convocatorias", url: "https://minciencias.gov.co/convocatorias/todas",
    tipo: "enlaces", grupo: "investigacion", filtro: "/node/", exigirArea: false, activo: true },
  { id: "minciencias-rss", nombre: "Minciencias · noticias", url: "https://minciencias.gov.co/rss.xml",
    tipo: "rss", grupo: "investigacion", filtro: "convocatoria", exigirArea: true, activo: true },
  { id: "cnsc", nombre: "CNSC · procesos de selección", url: "https://www.cnsc.gov.co/",
    tipo: "enlaces", grupo: "concurso", filtro: "proceso de selecci|convocatoria|inscripci", exigirArea: false, activo: true },
];

// Portales comerciales: sus términos no permiten leerlos con un programa, así que Rumbo solo
// te deja las búsquedas listas para abrir en el navegador.
export function busquedasPortales(consulta) {
  const q = encodeURIComponent(consulta.trim());
  const slug = consulta.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return [
    { nombre: "LinkedIn", url: `https://www.linkedin.com/jobs/search/?keywords=${q}&location=Colombia` },
    { nombre: "Indeed", url: `https://co.indeed.com/jobs?q=${q}&l=Colombia` },
    { nombre: "Computrabajo", url: `https://co.computrabajo.com/trabajo-de-${slug}` },
    { nombre: "elempleo", url: "https://www.elempleo.com/co/" },
    { nombre: "Servicio Público de Empleo", url: "https://www.serviciodeempleo.gov.co/" },
    { nombre: "SIMO (CNSC)", url: "https://simo.cnsc.gov.co/" },
  ];
}

export const BUSQUEDAS_POR_DEFECTO = () => ["psicólogo forense", "psicología jurídica", "psicólogo clínico", "analista de datos psicología"];

// ---------- Documentos ----------
// Una lista común: si ya tienes el diploma traducido, sirve para todas las postulaciones.
export const DOCUMENTOS = [
  { id: "cedula", nombre: "Cédula de ciudadanía" },
  { id: "pasaporte", nombre: "Pasaporte vigente" },
  { id: "diploma", nombre: "Diploma o acta de grado del pregrado" },
  { id: "notas", nombre: "Certificado de notas (con promedio)" },
  { id: "traducciones", nombre: "Traducciones al inglés (o al alemán) de diploma y notas" },
  { id: "ingles", nombre: "Examen de inglés vigente (TOEFL iBT / IELTS)" },
  { id: "cv", nombre: "Hoja de vida (CV) en el formato que pida cada una" },
  { id: "motivacion", nombre: "Carta de motivación / ensayo de propósito" },
  { id: "personal", nombre: "Personal statement" },
  { id: "recomendaciones", nombre: "Cartas de recomendación (académicas o profesionales)" },
  { id: "experiencia", nombre: "Certificados de experiencia laboral" },
  { id: "admision", nombre: "Carta de admisión o soporte de solicitud de cupo" },
  { id: "presupuesto", nombre: "Presupuesto de estudios" },
  { id: "pago", nombre: "Pago de la inscripción" },
];

// ---------- Becas ----------
// fechas: { etiqueta, fecha (AAAA-MM-DD) o null, tipo: "cierre" | "apertura" | "resultado" | "otra", estado }
export const BECAS = [
  {
    id: "colfuturo",
    nombre: "Programa Crédito-Beca COLFUTURO 2027",
    entidad: "COLFUTURO",
    destino: "Cualquier país",
    para: "Maestría o doctorado en el exterior, en cualquier área (incluye psicología).",
    enlace: "https://www.colfuturo.org/programas/credito-beca/convocatoria",
    consultado: "2026-12-11",
    fechas: [
      { etiqueta: "Abre la convocatoria", fecha: "2027-01-04", tipo: "apertura" },
      { etiqueta: "Cierra la convocatoria", fecha: "2027-03-04", tipo: "cierre" },
      { etiqueta: "Resultados", fecha: "2027-05-18", tipo: "resultado" },
      { etiqueta: "Plazo para legalizar el crédito", fecha: "2028-12-31", tipo: "otra" },
    ],
    requisitos: [
      "Ser colombiano.",
      "Tener título de pregrado (la página no da un promedio mínimo).",
      "Tener el programa de posgrado elegido y certificar la admisión como indica la página.",
      "El segundo idioma no se pide al postular: solo si te seleccionan, al legalizar.",
      "Inscripción de $75.000 COP, pagada en el mismo formulario.",
      "Hasta USD 50.000 de crédito; una parte se vuelve beca si te gradúas y regresas a Colombia.",
    ],
    documentos: ["cedula", "diploma", "notas", "admision", "motivacion", "presupuesto", "pago"],
    notas: "El formulario solo está abierto en las fechas de la convocatoria. Se puede sumar el complemento DAAD–COLFUTURO si estudias en Alemania.",
  },
  {
    id: "fulbright",
    nombre: "Beca Fulbright de maestría en EE. UU. (J. William Fulbright Program)",
    entidad: "Fulbright Colombia",
    destino: "Estados Unidos",
    para: "Maestría en EE. UU. para profesionales con al menos un año de experiencia.",
    enlace: "https://fulbright.edu.co/en/portfolio-academico/j-william-fulbright-program/",
    consultado: "2026-12-12",
    fechas: [
      { etiqueta: "Cerró la convocatoria 2026 (cohorte 2027)", fecha: "2026-05-15", tipo: "cierre" },
      { etiqueta: "Convocatoria 2027", fecha: null, tipo: "apertura", estado: "por anunciar" },
    ],
    requisitos: [
      "Ser colombiano, con título profesional.",
      "Promedio acumulado mínimo de 4,0 sobre 5,0 en cada programa terminado.",
      "Al menos un año de experiencia profesional certificada.",
      "TOEFL iBT con 85 puntos o más.",
      "Al terminar, volver a Colombia y vivir aquí al menos dos años.",
      "Áreas prioritarias en 2026: IA y ciencia de datos, STEAM, seguridad y paz, entre otras.",
    ],
    documentos: ["cedula", "diploma", "notas", "ingles", "cv", "motivacion", "personal", "recomendaciones", "experiencia"],
    notas: "Piden tres cartas de recomendación y dos ensayos (objetivos de estudio y personal statement). La convocatoria 2027 aún no tiene fecha en la página.",
  },
  {
    id: "daad-colfuturo",
    nombre: "DAAD–COLFUTURO (complemento para estudiar en Alemania)",
    entidad: "DAAD",
    destino: "Alemania",
    para: "Beneficiarios del Crédito-Beca de COLFUTURO que estudien en Alemania, en todas las áreas.",
    enlace: "https://www.daad.co/es/becas/becas-de-posgrado/maestria-2/",
    consultado: "2026-12-12",
    fechas: [
      { etiqueta: "Cerró la convocatoria 2026", fecha: "2026-03-02", tipo: "cierre" },
      { etiqueta: "Convocatoria 2027 (se inscribe por COLFUTURO)", fecha: null, tipo: "cierre", estado: "por anunciar" },
      { etiqueta: "Asesoría DAAD: maestría en Alemania (WebEx, 3:00 p. m.)", fecha: "2027-01-26", tipo: "otra" },
    ],
    requisitos: [
      "Ser colombiano y beneficiario del Crédito-Beca de COLFUTURO.",
      "El DAAD da una beca parcial que reduce el crédito: tiquetes, 195 € al mes en maestría, seguro y curso de alemán.",
    ],
    documentos: ["cedula", "diploma", "notas", "admision", "motivacion"],
    notas: "Las demás becas de maestría del DAAD para colombianos (STEM, Helmut-Schmidt, artes) no incluyen psicología; la de STEM cerró el 3 de septiembre de 2026.",
  },
];

// ---------- Maestrías ----------
export const PROGRAMAS = [
  {
    id: "ucl-cds",
    nombre: "MSc Cognitive and Decision Sciences",
    universidad: "University College London (UCL)",
    pais: "Reino Unido",
    area: "datos",
    idioma: "Inglés",
    duracion: "1 año (tiempo completo)",
    costo: "£40.800 al año (estudiantes internacionales, 2027/28)",
    enlace: "https://www.ucl.ac.uk/prospective-students/graduate/taught-degrees/cognitive-and-decision-sciences-msc",
    consultado: "2026-12-12",
    fechas: [
      { etiqueta: "Abren las solicitudes", fecha: "2026-10-19", tipo: "apertura" },
      { etiqueta: "Cierre para quien necesita visa", fecha: "2027-03-22", tipo: "cierre" },
    ],
    requisitos: [
      "Pregrado con nota equivalente a «upper second-class» (2:1) del Reino Unido.",
      "Inglés nivel 2 de UCL.",
      "Personal statement y una referencia.",
      "Pago de £90 al enviar la solicitud.",
      "Revisan por orden de llegada desde noviembre: postular temprano ayuda.",
    ],
    documentos: ["pasaporte", "diploma", "notas", "traducciones", "ingles", "personal", "recomendaciones", "pago"],
  },
  {
    id: "uva-bds",
    nombre: "MSc Psychology: Behavioural Data Science",
    universidad: "Universiteit van Amsterdam (UvA)",
    pais: "Países Bajos",
    area: "datos",
    idioma: "Inglés",
    duracion: "1 año",
    costo: "Por confirmar en la página",
    enlace: "https://www.uva.nl/en/programmes/masters/psychology-behavioural-data-science/application-and-admission/application-and-admission.html",
    consultado: null,
    fechas: [{ etiqueta: "Cierre para estudiantes de fuera de la UE", fecha: null, tipo: "cierre", estado: "por confirmar" }],
    requisitos: ["Revisa en la página los requisitos de estadística y programación, y el examen de inglés."],
    documentos: ["pasaporte", "diploma", "notas", "traducciones", "ingles", "cv", "motivacion"],
    notas: "No pude abrir la página oficial al armar Rumbo; el revisor la vigila y te avisa cuando cambie.",
  },
  {
    id: "um-forense",
    nombre: "Master Forensic Psychology",
    universidad: "Maastricht University",
    pais: "Países Bajos",
    area: "forense",
    idioma: "Inglés",
    duracion: "Por confirmar (empieza en septiembre)",
    costo: "Por confirmar en la página de matrícula",
    enlace: "https://www.maastrichtuniversity.nl/education/master/programmes/forensic-psychology/admission-requirements",
    consultado: null,
    fechas: [{ etiqueta: "Cierre para estudiantes de fuera de la UE", fecha: null, tipo: "cierre", estado: "por confirmar" }],
    requisitos: ["La página de requisitos tiene el resumen de fechas y el inglés que piden.", "La postulación empieza en Studielink."],
    documentos: ["pasaporte", "diploma", "notas", "traducciones", "ingles", "cv", "motivacion", "recomendaciones"],
  },
  {
    id: "um-legal",
    nombre: "Master Psychology | Legal Psychology",
    universidad: "Maastricht University",
    pais: "Países Bajos",
    area: "forense",
    idioma: "Inglés",
    duracion: "Por confirmar",
    costo: "Por confirmar",
    enlace: "https://www.maastrichtuniversity.nl/education/master/programmes/psychology-legal-psychology/admission-requirements",
    consultado: null,
    fechas: [{ etiqueta: "Cierre para estudiantes de fuera de la UE", fecha: null, tipo: "cierre", estado: "por confirmar" }],
    requisitos: ["Revisa en la página los requisitos de admisión y de inglés."],
    documentos: ["pasaporte", "diploma", "notas", "traducciones", "ingles", "cv", "motivacion"],
  },
  {
    id: "usta-juridica",
    nombre: "Maestría en Psicología Jurídica",
    universidad: "Universidad Santo Tomás (Bogotá)",
    pais: "Colombia",
    area: "forense",
    idioma: "Español",
    duracion: "Por confirmar",
    costo: "Por confirmar",
    enlace: "https://plegables.usta.edu.co/pdf/posgrados-presencial/maestria_en_psicologia_juridica.pdf",
    consultado: null,
    fechas: [{ etiqueta: "Inscripciones", fecha: null, tipo: "cierre", estado: "por confirmar" }],
    requisitos: ["Revisa el plegable oficial y la oficina de posgrados para fechas y costos."],
    documentos: ["cedula", "diploma", "notas", "cv"],
  },
];

// Días antes de una fecha en que el revisor te avisa por ntfy.
export const RECORDATORIOS_POR_DEFECTO = () => [30, 14, 7, 1];
