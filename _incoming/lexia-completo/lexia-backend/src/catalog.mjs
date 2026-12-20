/**
 * Catálogo canónico de normas paraguayas (IDs verificados en BACN).
 * Actualizado con búsquedas reales al portal bacn.gov.py.
 * Prioriza estas fichas cuando el usuario pregunta por el código/ley base.
 */

export const CANONICAL = {
  trabajo: {
    id: "2608",
    law: "213/93",
    title: "Ley Nº 213 / ESTABLECE EL CODIGO DEL TRABAJO",
    area: "Laboral",
    tip: "Norma base del derecho del trabajo. Ha sido modificada (p. ej. Ley 496/95 y otras). Verifique el texto consolidado y reformas en BACN.",
    search: ["código del trabajo", "Ley 213 ESTABLECE EL CODIGO DEL TRABAJO"],
  },
  civil: {
    id: "5293",
    law: "1183/85",
    title: "Ley Nº 1183 / CODIGO CIVIL",
    area: "Civil",
    tip: "Código Civil paraguayo. Publicado en BACN (puede estar en partes). Confirme modificaciones posteriores.",
    search: ["código civil 1183", "Ley 1183 CODIGO CIVIL"],
  },
  cpc: {
    id: "3038",
    law: "1337/88",
    title: "Ley Nº 1337 / CODIGO PROCESAL CIVIL",
    area: "Procesal civil",
    tip: "Regula el proceso civil. Base para cómputo de plazos procesales civiles. Hay leyes modificatorias puntuales.",
    search: ["código procesal civil", "Ley 1337 CODIGO PROCESAL CIVIL"],
  },
  penal: {
    id: null, // búsqueda dinámica; BACN indexa muchas modificatorias
    law: "1160/97",
    title: "Ley Nº 1160/97 Código Penal",
    area: "Penal",
    tip: "Código Penal (Ley 1160/97) con múltiples reformas (p. ej. Ley 3440/08 y posteriores). Busque el texto vigente y consolidaciones en BACN.",
    search: ["Ley 1160 CODIGO PENAL", "modifica código penal 1160"],
  },
  cpp: {
    id: "203",
    law: "1286/98",
    title: "Ley Nº 1286 / CÓDIGO PROCESAL PENAL",
    area: "Procesal penal",
    tip: "Código Procesal Penal. Consulte también modificatorias y el portal del Poder Judicial para jurisprudencia.",
    search: ["código procesal penal 1286", "Ley 1286"],
  },
  ninez: {
    id: "5261",
    law: "1680/01",
    title: "Ley Nº 1680 / CODIGO DE LA NIÑEZ Y LA ADOLESCENCIA",
    area: "Niñez y adolescencia",
    tip: "Código de la Niñez y la Adolescencia. Existen leyes modificatorias (p. ej. sobre protección y procedimientos).",
    search: ["código de la niñez y la adolescencia", "Ley 1680"],
  },
  constitucion: {
    id: "9580",
    law: "1992",
    title: "CONSTITUCION DE LA REPUBLICA DEL PARAGUAY",
    area: "Constitucional",
    tip: "Constitución Nacional de 1992. Disponible en BACN. Materiales complementarios en la Biblioteca del Congreso.",
    search: ["CONSTITUCION DE LA REPUBLICA DEL PARAGUAY"],
  },
  migraciones: {
    id: "10973",
    law: "6984/22",
    title: "Ley Nº 6984 / DE MIGRACIONES",
    area: "Migraciones",
    tip: "Ley de Migraciones vigente. Confirme reglamentación y disposiciones especiales en BACN.",
    search: ["Ley 6984 migraciones"],
  },
  transito: {
    id: "4418",
    law: "5016/14",
    title: "Ley Nº 5016 / NACIONAL DE TRANSITO Y SEGURIDAD VIAL",
    area: "Tránsito",
    tip: "Ley Nacional de Tránsito y Seguridad Vial. Hay modificatorias posteriores.",
    search: ["Ley 5016 tránsito"],
  },
  arancel: {
    id: "2444",
    law: "1376/88",
    title: "Ley Nº 1376 / ARANCEL DE HONORARIOS DE ABOGADOS Y PROCURADORES",
    area: "Aranceles",
    tip: "Arancel de honorarios de abogados y procuradores. Verifique actualizaciones en BACN.",
    search: ["Ley 1376 arancel honorarios abogados"],
  },
};

/** Patrones → clave del catálogo */
export const AREA_PATTERNS = [
  { re: /c[oó]digo\s+del?\s+trabajo|ley\s*213\b|preaviso|despido|aguinaldo|indemnizaci[oó]n\s+laboral|salario\s+m[ií]nimo|contrato\s+de\s+trabajo|jornada\s+laboral|vacaciones\s+laborales/i, key: "trabajo" },
  { re: /c[oó]digo\s+civil|ley\s*1183\b|obligaciones\s+civiles|prescripci[oó]n\s+civil|capacidad\s+civil|personas\s+jur[ií]dicas|sucesi[oó]n|herencia/i, key: "civil" },
  { re: /c[oó]digo\s+procesal\s+civil|cpc\b|ley\s*1337\b|demanda\s+civil|contestaci[oó]n\s+de\s+la\s+demanda|embargo|ejecuci[oó]n\s+de\s+sentencia/i, key: "cpc" },
  { re: /c[oó]digo\s+penal|ley\s*1160\b|hecho\s+punible|tipicidad\s+penal/i, key: "penal" },
  { re: /c[oó]digo\s+procesal\s+penal|cpp\b|ley\s*1286\b|imputado|juicio\s+oral|audiencia\s+preliminar/i, key: "cpp" },
  { re: /ni[nñ]ez|adolescencia|ley\s*1680\b|menor\s+de\s+edad|patria\s+potestad|adopci[oó]n|alimentos?\s+de\s+menores/i, key: "ninez" },
  { re: /constituci[oó]n\s+nacional|carta\s+magna|garant[ií]as\s+constitucionales|derechos\s+fundamentales/i, key: "constitucion" },
  { re: /migraci[oó]n|extranjer|residencia\s+permanente|ley\s*6984\b/i, key: "migraciones" },
  { re: /tr[aá]nsito|seguridad\s+vial|ley\s*5016\b|licencia\s+de\s+conducir/i, key: "transito" },
  { re: /arancel|honorarios\s+de\s+abogado|ley\s*1376\b/i, key: "arancel" },
  { re: /jurisprudencia|fallo|acordada|corte\s+suprema|\bcsj\b/i, key: "jurisprudencia" },
  { re: /plazo|d[ií]as\s+h[aá]biles|d[ií]as\s+corridos|vencimiento|c[oó]mputo\s+de\s+plazo/i, key: "plazos" },
];

export function detectArea(text) {
  for (const p of AREA_PATTERNS) {
    if (p.re.test(text)) {
      if (p.key === "jurisprudencia") {
        return {
          key: "jurisprudencia",
          area: "Jurisprudencia",
          tip: "La jurisprudencia de la Corte Suprema se consulta en el portal del Poder Judicial (https://www.pj.gov.py). LexIA no inventa fallos.",
          canonical: null,
        };
      }
      if (p.key === "plazos") {
        return {
          key: "plazos",
          area: "Plazos procesales",
          tip: "Regla habitual: se excluye el día del acto o notificación. Días hábiles excluyen sábados, domingos y feriados. Si cae en inhábil, suele trasladarse al siguiente hábil. Use POST /api/plazo. Norma de referencia general: Código Procesal Civil.",
          canonical: CANONICAL.cpc,
        };
      }
      const c = CANONICAL[p.key];
      if (c) {
        return { key: p.key, area: c.area, tip: c.tip, canonical: c };
      }
    }
  }
  return null;
}

/** Reordena resultados BACN priorizando título que contiene número de ley / palabras clave */
export function rankResults(results, preferredLawNumber, preferredTerms = []) {
  const law = (preferredLawNumber || "").replace(/[^\d]/g, "");
  const terms = preferredTerms.map((t) => t.toLowerCase());
  return [...results].sort((a, b) => {
    const score = (r) => {
      let s = 0;
      const t = r.title.toLowerCase();
      if (law && t.includes(law)) s += 10;
      if (/^ley\s*n/i.test(r.title)) s += 2;
      for (const term of terms) {
        if (term && t.includes(term.toLowerCase())) s += 3;
      }
      if (r.category === "Leyes Paraguayas") s += 1;
      return s;
    };
    return score(b) - score(a);
  });
}
