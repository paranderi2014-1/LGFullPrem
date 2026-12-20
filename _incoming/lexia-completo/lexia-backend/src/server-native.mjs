/**
 * LexIA Paraguay — API Backend (Node nativo, sin dependencias)
 * Puerto: 8787
 *
 * GET  /api/health
 * GET  /api/search?q=&limit=
 * GET  /api/instrument/:id?title=
 * POST /api/chat          { message, includeExcerpt? }
 * POST /api/plazo         { startDate, days, mode, excludeStart? }
 * GET  /api/portals
 */

import http from "node:http";
import { URL } from "node:url";
import { detectArea, rankResults, CANONICAL } from "./catalog.mjs";

const PORT = Number(process.env.PORT || 8787);
const BACN_BASE = "https://www.bacn.gov.py";
const SEARCH_JSON = `${BACN_BASE}/buscar.php?j=si&s=`;
const UA = "LexIA-Paraguay/1.0 (+legal research; server)";
const TIMEOUT = 14000;

// ——— utils ———
function json(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Content-Length": Buffer.byteLength(data),
  });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

async function fetchText(url, accept = "*/*") {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": UA, Accept: accept },
      redirect: "follow",
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, url: res.url, text };
  } finally {
    clearTimeout(t);
  }
}

function slugify(title) {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 90);
}

function buildUrl(id, title) {
  return `${BACN_BASE}/leyes-paraguayas/${id}/${slugify(title)}`;
}

function htmlToText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&deg;/g, "°")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ——— BACN ———
async function searchBacn(query, limit = 12) {
  const q = String(query || "").trim();
  if (q.length < 2) return { ok: false, error: "Mínimo 2 caracteres." };
  try {
    const r = await fetchText(SEARCH_JSON + encodeURIComponent(q), "application/json");
    if (!r.ok) return { ok: false, error: `BACN HTTP ${r.status}` };
    const data = JSON.parse(r.text);
    if (!Array.isArray(data)) return { ok: false, error: "Formato inesperado BACN." };
    const results = data
      .filter((i) => i.id_documento && i.titulo_documento)
      .slice(0, limit)
      .map((i) => {
        const id = String(i.id_documento);
        const title = String(i.titulo_documento).trim();
        return {
          id,
          title,
          category: (i.nombre_categoria || "Leyes Paraguayas").trim(),
          url: buildUrl(id, title),
          source: "BACN",
        };
      });
    return { ok: true, results };
  } catch (e) {
    return { ok: false, error: e.name === "AbortError" ? "Timeout BACN" : e.message };
  }
}

async function getInstrument(id, titleHint) {
  const candidates = [];
  if (titleHint) candidates.push(buildUrl(id, titleHint));
  candidates.push(
    `${BACN_BASE}/leyes-paraguayas/${id}/leyes-paraguayas`,
    `${BACN_BASE}/leyes-paraguayas/${id}/`
  );
  let last = "No encontrado";
  for (const url of candidates) {
    try {
      const r = await fetchText(url, "text/html");
      if (!r.ok || r.text.includes("Página no encontrada") || r.text.length < 800) {
        last = `HTTP ${r.status}`;
        continue;
      }
      const text = htmlToText(r.text);
      const title =
        r.text.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ||
        titleHint ||
        `Documento ${id}`;
      const dateMatch =
        r.text.match(/"datePublished"\s*:\s*"([^"]+)"/) ||
        r.text.match(/datePublished["\s:]+([0-9]{4}-[0-9]{2}-[0-9]{2})/);
      const t = (title + " " + text).toLowerCase();
      let vigencia =
        "Estado de vigencia no determinado automáticamente. Confirme en BACN y Gaceta Oficial.";
      if (/deroga|queda derogada/.test(t))
        vigencia = "El texto menciona derogaciones. Verifique normas posteriores.";
      else if (/modifica|ampl[ií]a/.test(t))
        vigencia = "Norma modificatoria. Consulte texto consolidado.";
      else if (/c[oó]digo/.test(t))
        vigencia = "Código base; puede haber modificaciones. Verifique consolidado.";

      return {
        ok: true,
        data: {
          id,
          title: title.replace(/\s+/g, " "),
          url: r.url || url,
          source: "BACN",
          excerpt: text.slice(0, 900) + (text.length > 900 ? "…" : ""),
          publishedAt: dateMatch?.[1],
          vigenciaNote: vigencia,
          fetchedAt: new Date().toISOString(),
        },
      };
    } catch (e) {
      last = e.message;
    }
  }
  return { ok: false, error: `Instrumento ${id}: ${last}` };
}

// ——— Plazos ———
const HOLIDAYS = new Set([
  "2025-01-01","2025-03-01","2025-04-17","2025-04-18","2025-05-01","2025-05-14","2025-05-15",
  "2025-06-12","2025-08-15","2025-09-29","2025-12-08","2025-12-25",
  "2026-01-01","2026-03-01","2026-04-02","2026-04-03","2026-05-01","2026-05-14","2026-05-15",
  "2026-06-12","2026-08-15","2026-09-29","2026-12-08","2026-12-25",
]);

function parseDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function fmtISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fmtEs(d) {
  return d.toLocaleDateString("es-PY", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}
function isWeekend(d) {
  const n = d.getDay();
  return n === 0 || n === 6;
}
function isBusiness(d) {
  return !isWeekend(d) && !HOLIDAYS.has(fmtISO(d));
}
function nextBusiness(d) {
  const n = new Date(d);
  n.setDate(n.getDate() + 1);
  while (!isBusiness(n)) n.setDate(n.getDate() + 1);
  return n;
}

function computeDeadline({ startDate, days, mode, excludeStart = true }) {
  if (!Number.isInteger(days) || days < 1) throw new Error("Días debe ser entero positivo.");
  let current = parseDate(startDate);
  if (Number.isNaN(current.getTime())) throw new Error("Fecha inválida (YYYY-MM-DD).");
  const notes = [];
  if (excludeStart) {
    current.setDate(current.getDate() + 1);
    notes.push("Se excluyó el día de inicio.");
  }
  if (mode === "corridos") {
    current.setDate(current.getDate() + (days - 1));
    while (!isBusiness(current)) {
      current = nextBusiness(current);
      notes.push("Vencimiento en inhábil → siguiente día hábil.");
    }
  } else {
    let counted = 0;
    while (counted < days) {
      if (isBusiness(current)) counted++;
      if (counted < days) current.setDate(current.getDate() + 1);
    }
    notes.push(`Se contaron ${days} días hábiles.`);
  }
  return {
    dueDate: fmtISO(current),
    dueDateFormatted: fmtEs(current),
    notes,
    disclaimer: "Herramienta de apoyo. Verifique texto legal vigente y feriados oficiales.",
  };
}

// ——— Chat grounded (catálogo canónico + ranking BACN) ———
function extractQuery(text, areaInfo) {
  if (areaInfo?.canonical?.search?.[0]) return areaInfo.canonical.search[0];
  const num = text.match(/ley\s*n?[ºo°]?\s*(\d{2,5})/i) || text.match(/\b(\d{3,5})\b/);
  if (num) return "ley " + num[1];
  const stop = new Set(["el","la","los","las","un","una","de","del","en","y","o","a","que","para","por","con","sobre","como","ley","paraguay","consulta","podés","podes","dónde","donde","cual","cuál"]);
  return text.toLowerCase().replace(/[¿?¡!.,;:()]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !stop.has(w)).slice(0, 6).join(" ") || text.slice(0, 60);
}

async function callGrok(system, user, context) {
  const key = process.env.XAI_API_KEY || process.env.GROK_API_KEY;
  if (!key) return null;
  const base = process.env.XAI_BASE_URL || "https://api.x.ai/v1";
  const model = process.env.XAI_MODEL || "grok-3";
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: system },
          { role: "user", content: `Consulta:\n${user}\n\nContexto oficial (ÚNICA base para hechos normativos):\n${context}\n\nRespondé en español profesional. Citá URLs. No inventes artículos ni fallos.` },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

async function handleChat(message, includeExcerpt = true) {
  const areaInfo = detectArea(message);
  const bacnQuery = extractQuery(message, areaInfo);
  let results = [];

  // 1) Si hay norma canónica, asegurarla en resultados
  if (areaInfo?.canonical?.id) {
    const c = areaInfo.canonical;
    results.push({
      id: c.id,
      title: c.title,
      category: "Leyes Paraguayas",
      url: buildUrl(c.id, c.title),
      source: "BACN",
      canonical: true,
    });
  }

  // 2) Búsqueda BACN en vivo + ranking
  if (areaInfo?.key !== "jurisprudencia") {
    const queries = [];
    if (areaInfo?.canonical?.search) queries.push(...areaInfo.canonical.search);
    if (bacnQuery) queries.push(bacnQuery);
    const seen = new Set(results.map((r) => r.id));
    for (const q of queries.slice(0, 2)) {
      const s = await searchBacn(q, 10);
      if (!s.ok) continue;
      const ranked = rankResults(
        s.results,
        areaInfo?.canonical?.law,
        areaInfo?.canonical ? [areaInfo.canonical.title, areaInfo.area] : []
      );
      for (const r of ranked) {
        if (!seen.has(r.id)) {
          seen.add(r.id);
          results.push(r);
        }
      }
    }
  }

  // 3) Extracto de la ficha canónica o del mejor resultado
  let excerpt = null;
  if (includeExcerpt) {
    const primary =
      results.find((r) => r.canonical) ||
      results[0];
    if (primary) {
      const inst = await getInstrument(primary.id, primary.title);
      if (inst.ok) {
        excerpt = {
          title: inst.data.title,
          text: inst.data.excerpt,
          vigenciaNote: inst.data.vigenciaNote,
          url: inst.data.url,
          publishedAt: inst.data.publishedAt,
        };
      }
    }
  }

  const sources = results.slice(0, 10).map((r) => ({
    title: r.title,
    url: r.url,
    id: r.id,
    category: r.category,
    canonical: Boolean(r.canonical),
  }));

  const context = [
    areaInfo ? `Área: ${areaInfo.area}. ${areaInfo.tip}` : "",
    areaInfo?.canonical
      ? `Norma canónica: ${areaInfo.canonical.title} (Ley ${areaInfo.canonical.law}) ID BACN ${areaInfo.canonical.id || "búsqueda dinámica"}`
      : "",
    results.length
      ? "Resultados BACN (ordenados por relevancia):\n" +
        results
          .slice(0, 8)
          .map((r) => `- ${r.title} | ID ${r.id} | ${r.url}`)
          .join("\n")
      : "Sin resultados BACN en esta consulta.",
    excerpt
      ? `Extracto oficial (${excerpt.title}):\n${excerpt.text}\nNota vigencia: ${excerpt.vigenciaNote}\nURL: ${excerpt.url}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const system = `Sos LexIA, asistente jurídico de Paraguay para abogados.
REGLAS: Solo usá el contexto oficial recuperado. Nunca inventes artículos, números de ley, fechas ni fallos.
Citá siempre URL de BACN u otro portal oficial. Si el contexto no alcanza, decilo y orientá al portal.
No emitas dictamen: es orientación profesional basada en fuentes.`;

  const llm = await callGrok(system, message, context);
  if (llm) {
    return {
      ok: true,
      answer: llm,
      sources,
      area: areaInfo?.area,
      model: "grok",
      meta: { bacnQuery, fetchedAt: new Date().toISOString(), catalogKey: areaInfo?.key },
    };
  }

  // Template grounded enriquecido
  const parts = [];
  if (areaInfo) {
    parts.push(`**Área:** ${areaInfo.area}`);
    parts.push(areaInfo.tip);
  }
  if (areaInfo?.canonical) {
    const c = areaInfo.canonical;
    parts.push(
      `**Norma de referencia:** ${c.title} (Ley ${c.law})` +
        (c.id ? ` — [Ficha BACN](${buildUrl(c.id, c.title)})` : "")
    );
  }
  if (areaInfo?.key === "plazos" || /plazo|d[ií]as\s+h[aá]biles|d[ií]as\s+corridos/i.test(message)) {
    parts.push(
      "Cómputo habitual de plazos: (1) se excluye el día del acto/notificación; (2) en días hábiles no se cuentan sábados, domingos ni feriados; (3) vencimiento en inhábil → siguiente día hábil. Endpoint: POST /api/plazo. Contraste siempre con el CPC u otras normas especiales."
    );
  }
  if (results.length) {
    parts.push("**Normas y documentos en BACN** (priorizados):");
    results.slice(0, 8).forEach((r, i) => {
      const tag = r.canonical ? " ★ canónica" : "";
      parts.push(`${i + 1}. ${r.title} (ID ${r.id}${tag}) — ${r.url}`);
    });
    parts.push(
      "Abra la ficha oficial para el texto completo, vigencia, modificaciones y derogaciones. LexIA no afirma vigencia sin constancia en la fuente."
    );
  } else if (areaInfo?.key !== "jurisprudencia") {
    parts.push(
      "No se obtuvieron resultados adicionales en BACN. Pruebe el número exacto de ley o el buscador oficial: https://www.bacn.gov.py/buscar/buscar"
    );
  }
  if (excerpt) {
    parts.push(`**Extracto de ficha oficial — ${excerpt.title}:**`);
    parts.push(excerpt.text.slice(0, 750) + (excerpt.text.length > 750 ? "…" : ""));
    parts.push(`Nota de vigencia: ${excerpt.vigenciaNote}`);
    if (excerpt.publishedAt) parts.push(`Fecha registrada en ficha: ${excerpt.publishedAt}`);
    parts.push(`Fuente: ${excerpt.url}`);
  }
  parts.push(
    "**Portales oficiales:** https://www.bacn.gov.py · https://www.pj.gov.py · https://www.gacetaoficial.gov.py · https://silpy.congreso.gov.py · https://www.congreso.gov.py"
  );
  parts.push(
    "_Respuesta fundamentada en catálogo canónico + búsqueda BACN en tiempo real. No constituye dictamen jurídico._"
  );

  return {
    ok: true,
    answer: parts.join("\n\n"),
    sources,
    area: areaInfo?.area,
    model: "grounded-template",
    meta: { bacnQuery, fetchedAt: new Date().toISOString(), catalogKey: areaInfo?.key },
  };
}

const PORTALS = [
  { name: "BACN — Leyes Paraguayas", url: "https://www.bacn.gov.py/leyes-paraguayas", role: "Normativa principal" },
  { name: "BACN — Buscador", url: "https://www.bacn.gov.py/buscar/buscar", role: "Búsqueda oficial" },
  { name: "Congreso Nacional", url: "https://www.congreso.gov.py", role: "Poder Legislativo" },
  { name: "Poder Judicial / CSJ", url: "https://www.pj.gov.py", role: "Jurisprudencia" },
  { name: "Gaceta Oficial", url: "https://www.gacetaoficial.gov.py", role: "Publicación oficial" },
  { name: "SILPY", url: "https://silpy.congreso.gov.py", role: "Trámite legislativo" },
];

// ——— HTTP server ———
const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
    });
    return res.end();
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const path = url.pathname;

  try {
    if (req.method === "GET" && (path === "/" || path === "/api/health")) {
      return json(res, 200, {
        ok: true,
        name: "LexIA Paraguay API",
        time: new Date().toISOString(),
        grokConfigured: Boolean(process.env.XAI_API_KEY || process.env.GROK_API_KEY),
      });
    }

    if (req.method === "GET" && path === "/api/search") {
      const q = url.searchParams.get("q") || "";
      const limit = Math.min(Number(url.searchParams.get("limit") || 12), 25);
      const result = await searchBacn(q, limit);
      return json(res, result.ok ? 200 : 502, result);
    }

    if (req.method === "GET" && path.startsWith("/api/instrument/")) {
      const id = path.replace("/api/instrument/", "").split("?")[0];
      const title = url.searchParams.get("title") || undefined;
      const result = await getInstrument(id, title);
      return json(res, result.ok ? 200 : 404, result);
    }

    if (req.method === "GET" && path === "/api/portals") {
      return json(res, 200, { ok: true, portals: PORTALS });
    }

    if (req.method === "POST" && path === "/api/chat") {
      const body = await readBody(req);
      if (!body.message || typeof body.message !== "string") {
        return json(res, 400, { ok: false, error: "Campo message requerido" });
      }
      const result = await handleChat(body.message, body.includeExcerpt !== false);
      return json(res, result.ok ? 200 : 400, result);
    }

    if (req.method === "POST" && path === "/api/plazo") {
      const body = await readBody(req);
      try {
        const data = computeDeadline({
          startDate: body.startDate || "",
          days: Number(body.days),
          mode: body.mode === "corridos" ? "corridos" : "habiles",
          excludeStart: body.excludeStart !== false,
        });
        return json(res, 200, { ok: true, data });
      } catch (e) {
        return json(res, 400, { ok: false, error: e.message });
      }
    }

    return json(res, 404, { ok: false, error: "No encontrado" });
  } catch (e) {
    return json(res, 500, { ok: false, error: e.message || "Error interno" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`LexIA API → http://127.0.0.1:${PORT}`);
  console.log(`Grok LLM: ${process.env.XAI_API_KEY || process.env.GROK_API_KEY ? "configurado" : "template grounded (sin API key)"}`);
});
