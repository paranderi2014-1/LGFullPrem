/**
 * Motor de chat fundamentado — server-side
 * 1) Detecta área jurídica
 * 2) Consulta BACN
 * 3) Opcionalmente obtiene extracto de ficha
 * 4) Si hay XAI_API_KEY / GROK_API_KEY, enriquece con LLM estricto
 * 5) Si no, responde con plantilla profesional grounded
 */

import { searchBacn, getInstrument, type NormHit } from "./bacn.js";

export type ChatMessage = { role: "user" | "assistant" | "system"; content: string };

export type ChatRequest = {
  message: string;
  history?: ChatMessage[];
  includeExcerpt?: boolean;
};

export type ChatSource = {
  title: string;
  url: string;
  id?: string;
  category?: string;
};

export type ChatResponse = {
  ok: true;
  answer: string;
  sources: ChatSource[];
  area?: string;
  model: "grounded-template" | "grok";
  meta: {
    bacnQuery: string;
    fetchedAt: string;
  };
} | {
  ok: false;
  error: string;
};

type LegalMatch = {
  re: RegExp;
  q: string | null;
  area: string;
  tip: string;
};

const LEGAL_MAP: LegalMatch[] = [
  {
    re: /c[oó]digo\s+del?\s+trabajo|ley\s*213\b|c[oó]digo\s+laboral|preaviso|indemnizaci[oó]n\s+laboral|despido|aguinaldo|salario\s+m[ií]nimo|contrato\s+de\s+trabajo/i,
    q: "código del trabajo",
    area: "Laboral",
    tip: "La norma base es la Ley Nº 213/93 Código del Trabajo (con modificaciones posteriores). Verifique el texto consolidado en BACN.",
  },
  {
    re: /c[oó]digo\s+civil|ley\s*1183\b|obligaciones|prescripci[oó]n\s+civil|capacidad\s+civil/i,
    q: "código civil 1183",
    area: "Civil",
    tip: "El Código Civil es la Ley Nº 1183/85. Publicado en BACN; confirme modificaciones posteriores.",
  },
  {
    re: /c[oó]digo\s+procesal\s+civil|cpc\b|ley\s*1337\b|demanda|contestaci[oó]n|notificaci[oó]n|embargo/i,
    q: "código procesal civil",
    area: "Procesal civil",
    tip: "El Código Procesal Civil (Ley Nº 1337) regula el proceso civil. Use el módulo de plazos de LexIA como apoyo de cómputo.",
  },
  {
    re: /c[oó]digo\s+penal|ley\s*1160\b|delito|pena\b/i,
    q: "código penal",
    area: "Penal",
    tip: "El Código Penal es la Ley Nº 1160/97 (con reformas). Texto oficial en BACN.",
  },
  {
    re: /c[oó]digo\s+procesal\s+penal|cpp\b|ley\s*1286\b|imputado|juicio\s+oral/i,
    q: "código procesal penal",
    area: "Procesal penal",
    tip: "El Código Procesal Penal (Ley Nº 1286/98) rige el proceso penal. Consulte BACN y jurisprudencia en el portal del Poder Judicial.",
  },
  {
    re: /ni[nñ]ez|adolescencia|ley\s*1680\b|menor\s+de\s+edad|adopci[oó]n/i,
    q: "código de la niñez y la adolescencia",
    area: "Niñez y adolescencia",
    tip: "Norma central: Ley Nº 1680/01 Código de la Niñez y la Adolescencia.",
  },
  {
    re: /constituci[oó]n|carta\s+magna|garant[ií]as\s+constitucionales/i,
    q: "constitución de la república del paraguay",
    area: "Constitucional",
    tip: "Constitución de la República del Paraguay (1992), disponible en BACN.",
  },
  {
    re: /migraci[oó]n|extranjer|residencia|ley\s*6984\b/i,
    q: "migraciones",
    area: "Migraciones",
    tip: "Ley Nº 6984/22 de Migraciones. Confirme texto y reglamentación en BACN.",
  },
  {
    re: /tr[aá]nsito|seguridad\s+vial|ley\s*5016\b/i,
    q: "tránsito y seguridad vial",
    area: "Tránsito",
    tip: "Ley Nº 5016/14 de Tránsito y Seguridad Vial.",
  },
  {
    re: /funci[oó]n\s+p[uú]blica|servicio\s+civil|ley\s*1626|ley\s*7445/i,
    q: "función pública",
    area: "Función pública",
    tip: "Régimen de función pública (Ley 1626/00 y actualizaciones, p. ej. Ley 7445/25). Verifique vigencia en BACN.",
  },
  {
    re: /jurisprudencia|fallo|acordada|corte\s+suprema|csj/i,
    q: null,
    area: "Jurisprudencia",
    tip: "Consulte el portal del Poder Judicial / CSJ (https://www.pj.gov.py). LexIA no inventa fallos.",
  },
  {
    re: /plazo|d[ií]as\s+h[aá]biles|d[ií]as\s+corridos|vencimiento|c[oó]mputo/i,
    q: "código procesal civil",
    area: "Plazos procesales",
    tip: "Regla habitual: se excluye el día del acto/notificación. Días hábiles excluyen sábados, domingos y feriados. Use el módulo Plazos de LexIA.",
  },
];

function matchLegal(text: string): LegalMatch | null {
  for (const m of LEGAL_MAP) {
    if (m.re.test(text)) return m;
  }
  return null;
}

function extractQuery(text: string, matched: LegalMatch | null): string {
  if (matched?.q) return matched.q;
  const num = text.match(/ley\s*n?[ºo°]?\s*(\d{2,5})/i) || text.match(/\b(\d{3,5})\b/);
  if (num) return `ley ${num[1]}`;
  const stop = new Set([
    "el","la","los","las","un","una","de","del","en","y","o","a","que","para","por","con","sobre",
    "como","cual","dónde","donde","busca","buscá","consultar","norma","ley","paraguay","paraguayo",
    "tengo","consulta","podrías","podes","podés","decir","cuál","es","me",
  ]);
  const words = text
    .toLowerCase()
    .replace(/[¿?¡!.,;:()«»"]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !stop.has(w));
  return words.slice(0, 6).join(" ") || text.slice(0, 80);
}

function buildTemplateAnswer(
  userText: string,
  matched: LegalMatch | null,
  results: NormHit[],
  excerpt?: { title: string; text: string; vigenciaNote: string; url: string }
): string {
  const parts: string[] = [];

  if (matched) {
    parts.push(`**Área:** ${matched.area}`);
    parts.push(matched.tip);
  }

  if (/plazo|d[ií]as\s+h[aá]biles|d[ií]as\s+corridos|vencimiento/i.test(userText)) {
    parts.push(
      "Para el cómputo de plazos: (1) suele excluirse el día del acto o notificación; (2) en días hábiles no se cuentan sábados, domingos ni feriados; (3) si el vencimiento cae en inhábil, se traslada al siguiente hábil. Use el módulo Plazos de LexIA y contraste con el CPC u otras normas aplicables."
    );
  }

  if (results.length) {
    parts.push("**Normas / documentos localizados en BACN:**");
    results.slice(0, 7).forEach((r, i) => {
      parts.push(`${i + 1}. ${r.title} (ID ${r.id}) — ${r.url}`);
    });
    parts.push(
      "Abra la ficha oficial para el texto completo, vigencia, modificaciones y derogaciones. LexIA no afirma vigencia sin constancia en la fuente."
    );
  } else if (matched?.q !== null) {
    parts.push(
      "No se obtuvieron resultados directos en BACN para esta consulta. Pruebe con el número de ley o el nombre exacto del código en el módulo Investigación o en https://www.bacn.gov.py/buscar/buscar"
    );
  }

  if (excerpt) {
    parts.push(`**Extracto de ficha oficial (${excerpt.title}):**`);
    parts.push(excerpt.text.slice(0, 700) + (excerpt.text.length > 700 ? "…" : ""));
    parts.push(`Nota de vigencia: ${excerpt.vigenciaNote}`);
    parts.push(`Fuente: ${excerpt.url}`);
  }

  parts.push(
    "**Portales oficiales:** BACN (https://www.bacn.gov.py) · Poder Judicial (https://www.pj.gov.py) · Gaceta Oficial (https://www.gacetaoficial.gov.py) · SILPY (https://silpy.congreso.gov.py) · Congreso (https://www.congreso.gov.py)"
  );
  parts.push(
    "_Respuesta fundamentada en fuentes oficiales. No constituye dictamen jurídico ni sustituye el criterio profesional ni el texto vigente._"
  );

  return parts.join("\n\n");
}

/** Llamada opcional a API compatible con OpenAI (xAI Grok) */
async function callGrok(
  system: string,
  user: string,
  context: string
): Promise<string | null> {
  const key = process.env.XAI_API_KEY || process.env.GROK_API_KEY;
  if (!key) return null;

  const base = process.env.XAI_BASE_URL || "https://api.x.ai/v1";
  const model = process.env.XAI_MODEL || "grok-3";

  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: system },
          {
            role: "user",
            content: `Consulta del abogado:\n${user}\n\n---\nContexto oficial recuperado (ÚNICA base permitida para afirmar hechos normativos):\n${context}\n---\nRespondé en español paraguayo profesional. Citá fuentes con URL. Si el contexto no alcanza, decilo expresamente. No inventes artículos ni fallos.`,
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

const SYSTEM_PROMPT = `Sos LexIA, asistente jurídico de Paraguay para abogados.
REGLAS ESTRICTAS:
1. Solo basate en el contexto oficial recuperado (BACN y portales institucionales).
2. Nunca inventes leyes, artículos, números, fechas, fallos ni vigencia.
3. Toda afirmación normativa debe poder rastrearse a una fuente del contexto, con URL.
4. Si no hay información suficiente, decilo y orientá al portal oficial.
5. Diferenciá orientación profesional de dictamen: no sos un tribunal ni reemplazás al abogado.
6. Respondé en español claro, estructurado y profesional.`;

export async function handleChat(req: ChatRequest): Promise<ChatResponse> {
  const message = (req.message || "").trim();
  if (message.length < 2) {
    return { ok: false, error: "Mensaje demasiado corto." };
  }

  const matched = matchLegal(message);
  const bacnQuery = extractQuery(message, matched);

  let results: NormHit[] = [];
  if (matched?.q !== null) {
    const search = await searchBacn(bacnQuery, 8);
    if (search.ok) results = search.results;
  }

  // Extracto de la primera ficha si se pide y hay resultados
  let excerpt: { title: string; text: string; vigenciaNote: string; url: string } | undefined;
  if (req.includeExcerpt !== false && results[0]) {
    const inst = await getInstrument(results[0].id, results[0].title);
    if (inst.ok) {
      excerpt = {
        title: inst.data.title,
        text: inst.data.excerpt,
        vigenciaNote: inst.data.vigenciaNote,
        url: inst.data.url,
      };
    }
  }

  const sources: ChatSource[] = results.map((r) => ({
    title: r.title,
    url: r.url,
    id: r.id,
    category: r.category,
  }));
  if (excerpt) {
    sources.unshift({ title: excerpt.title, url: excerpt.url });
  }

  const contextBlocks = [
    matched ? `Área detectada: ${matched.area}. Nota: ${matched.tip}` : "",
    results.length
      ? "Resultados BACN:\n" +
        results.map((r) => `- ${r.title} | ${r.url} | ID ${r.id}`).join("\n")
      : "Sin resultados BACN.",
    excerpt
      ? `Extracto (${excerpt.title}):\n${excerpt.text}\nVigencia: ${excerpt.vigenciaNote}\nURL: ${excerpt.url}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const llm = await callGrok(SYSTEM_PROMPT, message, contextBlocks);
  if (llm) {
    return {
      ok: true,
      answer: llm,
      sources,
      area: matched?.area,
      model: "grok",
      meta: { bacnQuery, fetchedAt: new Date().toISOString() },
    };
  }

  return {
    ok: true,
    answer: buildTemplateAnswer(message, matched, results, excerpt),
    sources,
    area: matched?.area,
    model: "grounded-template",
    meta: { bacnQuery, fetchedAt: new Date().toISOString() },
  };
}

export const OFFICIAL_PORTALS = [
  { name: "BACN — Leyes Paraguayas", url: "https://www.bacn.gov.py/leyes-paraguayas", role: "Normativa principal" },
  { name: "BACN — Buscador", url: "https://www.bacn.gov.py/buscar/buscar", role: "Búsqueda oficial" },
  { name: "Congreso Nacional", url: "https://www.congreso.gov.py", role: "Poder Legislativo" },
  { name: "Poder Judicial / CSJ", url: "https://www.pj.gov.py", role: "Jurisprudencia y justicia" },
  { name: "Gaceta Oficial", url: "https://www.gacetaoficial.gov.py", role: "Publicación oficial" },
  { name: "SILPY", url: "https://silpy.congreso.gov.py", role: "Trámite legislativo" },
] as const;
