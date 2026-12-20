import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";

const UA = "Mozilla/5.0 (compatible; LexIAParaguay/1.0; consulta de paginas publicas)";
const BACN_SEARCH = "https://www.bacn.gov.py/buscar.php";

export type NormHit = {
  id: string;
  title: string;
  category: string;
  url: string;
  source: "BACN";
  sourceLabel: string;
};

export type Instrument = {
  url: string;
  title: string;
  promulgated: string | null;
  excerpt: string;
  vigencia: "no-declarada" | "titulo-modifica" | "titulo-deroga";
  vigenciaNote: string;
  related: NormHit[];
  fetchedAt: string;
  warnings: string[];
};

export type PortalStatus = {
  id: string;
  name: string;
  institution: string;
  url: string;
  role: string;
  accessNote: string;
  robotsPolicy: string;
  httpStatus: number | null;
  reachable: boolean | null;
  checkedAt: string | null;
  note: string | null;
};

type CacheEntry = { at: number; value: unknown };
const cache = new Map<string, CacheEntry>();

function fromCache<T>(key: string, ttlMs: number): T | null {
  const hit = cache.get(key);
  if (!hit || Date.now() - hit.at > ttlMs) return null;
  return hit.value as T;
}

function toCache(key: string, value: unknown): void {
  cache.set(key, { at: Date.now(), value });
}

async function fetchText(url: string, ms = 12000): Promise<{ status: number; ok: boolean; text: string; error?: string }> {
  try {
    const res = await fetch(url, {
      headers: {
        Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
        "User-Agent": UA,
      },
      signal: AbortSignal.timeout(ms),
      redirect: "follow",
    });
    const text = (await res.text()).slice(0, 1_600_000);
    return { status: res.status, ok: res.ok, text };
  } catch (error) {
    return {
      status: 0,
      ok: false,
      text: "",
      error: error instanceof Error ? error.message : "fallo de red",
    };
  }
}

function bacnSlug(value: string): string {
  return value.replace(/[^a-z0-9\s]/gi, "").replace(/[_\s]/g, "-").toLowerCase();
}

function rank(hit: NormHit): number {
  const category = hit.category.toLowerCase();
  if (category.includes("leyes")) return 0;
  if (category.includes("conoce")) return 1;
  return 2;
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    nbsp: " ",
    amp: "&",
    quot: '"',
    apos: "'",
    lt: "<",
    gt: ">",
    aacute: "á",
    eacute: "é",
    iacute: "í",
    oacute: "ó",
    uacute: "ú",
    ntilde: "ñ",
    Aacute: "Á",
    Eacute: "É",
    Iacute: "Í",
    Oacute: "Ó",
    Uacute: "Ú",
    Ntilde: "Ñ",
    uuml: "ü",
    ordm: "º",
    deg: "°",
  };
  return value
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (all, name: string) => named[name] ?? all);
}

function htmlToText(html: string): string {
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d|tr|blockquote)>/gi, "\n");
  return decodeEntities(stripped.replace(/<[^>]+>/g, " "))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function pickExcerpt(text: string): string {
  const markers = ["Fecha de Promulgación", "EL CONGRESO", "Artículo 1", "Articulo 1"];
  let start = -1;
  for (const marker of markers) {
    const index = text.toLowerCase().indexOf(marker.toLowerCase());
    if (index >= 0 && (start < 0 || index < start)) start = index;
  }
  const slice = text.slice(start >= 0 ? start : 0, (start >= 0 ? start : 0) + 3800).trim();
  return slice || "La ficha no entregó texto útil en el extracto automático.";
}

function vigenciaFromTitle(title: string): Pick<Instrument, "vigencia" | "vigenciaNote"> {
  const upper = title.toUpperCase();
  if (/\bDEROGA\b/.test(upper)) {
    return {
      vigencia: "titulo-deroga",
      vigenciaNote:
        "El título oficial contiene «DEROGA». Eso no prueba, por sí solo, qué texto quedó vigente. Hay que leer la ficha.",
    };
  }
  if (/\bMODIFICA\b/.test(upper) || /\bAMPL[IÍ]A\b/.test(upper)) {
    return {
      vigencia: "titulo-modifica",
      vigenciaNote:
        "El título oficial dice que esta norma modifica o amplía otra. El estado del texto resultante no viene declarado en el metadato leído.",
    };
  }
  return {
    vigencia: "no-declarada",
    vigenciaNote:
      "La ficha no declara, en lo que se pudo leer, si el texto está vigente, modificado o derogado.",
  };
}

function lawNumber(title: string): string | null {
  const match = title.match(/N[º°o.]?\s*(\d{2,5})/i);
  return match?.[1] ?? null;
}

async function searchBacn(query: string, limit = 12): Promise<NormHit[]> {
  const key = `s:${query}:${limit}`;
  const cached = fromCache<NormHit[]>(key, 10 * 60 * 1000);
  if (cached) return cached;
  const endpoint = new URL(BACN_SEARCH);
  endpoint.searchParams.set("j", "si");
  endpoint.searchParams.set("s", query);
  const res = await fetchText(endpoint.toString());
  if (!res.ok) {
    throw new Error(
      res.error
        ? `La BACN no respondió (${res.error}). No hay resultados sustitutos.`
        : `La BACN respondió HTTP ${res.status}. No hay resultados sustitutos.`,
    );
  }
  let data: unknown;
  try {
    data = JSON.parse(res.text);
  } catch {
    throw new Error("La BACN no devolvió un listado legible. No hay resultados sustitutos.");
  }
  if (!Array.isArray(data)) {
    throw new Error("La BACN no devolvió un listado. No hay resultados sustitutos.");
  }
  const hits: NormHit[] = [];
  const seen = new Set<string>();
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const item = row as {
      titulo_documento?: unknown;
      nombre_categoria?: unknown;
      id_documento?: unknown;
    };
    const title = String(item.titulo_documento ?? "").replace(/\s+/g, " ").trim();
    const category = String(item.nombre_categoria ?? "").trim();
    const id = String(item.id_documento ?? "").trim();
    if (!title || !category || !id || seen.has(id)) continue;
    seen.add(id);
    hits.push({
      id,
      title,
      category,
      url: `https://www.bacn.gov.py/${bacnSlug(category)}/${id}/${bacnSlug(title)}`,
      source: "BACN",
      sourceLabel: "Biblioteca y Archivo Central del Congreso Nacional",
    });
  }
  hits.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, "es"));
  const sliced = hits.slice(0, limit);
  toCache(key, sliced);
  return sliced;
}

function assertBacn(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("El enlace de la ficha no es válido.");
  }
  if (url.protocol !== "https:" || url.hostname !== "www.bacn.gov.py" || url.username || url.port) {
    throw new Error("Solo se leen fichas públicas de www.bacn.gov.py.");
  }
  return url;
}

async function readInstrument(rawUrl: string): Promise<Instrument> {
  const url = assertBacn(rawUrl);
  const key = `i:${url.toString()}`;
  const cached = fromCache<Instrument>(key, 30 * 60 * 1000);
  if (cached) return cached;
  const res = await fetchText(url.toString(), 15000);
  if (!res.ok) {
    throw new Error(
      res.error
        ? `No se pudo abrir la ficha (${res.error}).`
        : `La ficha respondió HTTP ${res.status}.`,
    );
  }
  const titleMatch = res.text.match(/<title>([\s\S]*?)<\/title>/i);
  const title = decodeEntities(titleMatch?.[1] ?? "Ficha sin título").replace(/\s+/g, " ").trim();
  const prom = res.text.match(/Fecha de Promulgaci[oó]n:\s*<\/strong>\s*([^<]+)/i);
  const promulgated = prom?.[1]?.replace(/\s+/g, " ").trim() || null;
  const text = htmlToText(res.text);
  const vigencia = vigenciaFromTitle(title);
  const number = lawNumber(title);
  let related: NormHit[] = [];
  if (number) {
    try {
      const hits = await searchBacn(number, 20);
      related = hits
        .filter((hit) => hit.url !== url.toString() && hit.id !== url.pathname.split("/")[2])
        .filter((hit) => new RegExp(`\\b${number}\\b`).test(hit.title))
        .filter((hit) => /MODIFICA|DEROGA|AMPL[IÍ]A/i.test(hit.title))
        .slice(0, 6);
    } catch {
      related = [];
    }
  }
  const instrument: Instrument = {
    url: url.toString(),
    title,
    promulgated,
    excerpt: pickExcerpt(text),
    ...vigencia,
    related,
    fetchedAt: new Date().toISOString(),
    warnings: [
      "Extracto automático de la ficha pública. Puede estar incompleto o cortado. La fuente es el enlace oficial.",
      promulgated
        ? `Fecha de promulgación impresa en la ficha: ${promulgated}.`
        : "La ficha no mostró una fecha de promulgación en el lugar esperado.",
    ],
  };
  toCache(key, instrument);
  return instrument;
}

function clip(value: string, max: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

async function askModel(messages: { role: "system" | "user" | "assistant"; content: string }[]): Promise<string> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) throw new Error("El asistente no está disponible en este entorno.");
  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(45000),
    body: JSON.stringify({
      model: "grok-4.5",
      temperature: 0.2,
      max_tokens: 700,
      messages,
    }),
  });
  if (!res.ok) {
    throw new Error(`El asistente no pudo responder (HTTP ${res.status}). No se inventa una contestación.`);
  }
  const body = (await res.json()) as {
    choices?: { message?: { content?: unknown } }[];
  };
  const content = body.choices?.[0]?.message?.content;
  const text =
    typeof content === "string"
      ? content
      : Array.isArray(content)
        ? content
            .map((part) =>
              part && typeof part === "object" && "text" in part ? String((part as { text: unknown }).text ?? "") : "",
            )
            .join("")
        : "";
  if (!text.trim()) throw new Error("El asistente devolvió una respuesta vacía.");
  return text.trim();
}

const SYSTEM = `Sos LexIA, apoyo de lectura para la práctica jurídica en la República del Paraguay. No sos un tribunal ni sustituís el criterio del abogado.
Reglas que no podés romper:
- No inventes leyes, números de artículo, fechas, jurisprudencia, salas ni citas.
- Solo podés afirmar un contenido normativo si aparece en el bloque FUENTES VERIFICADAS de este mensaje.
- Cada afirmación normativa debe nombrar el título y el enlace de esa fuente.
- Si la fuente no alcanza, decilo con esta frase: "No verificado en las fuentes consultadas." y ofrecé el enlace de búsqueda oficial.
- No completes de memoria el derecho paraguayo ni el de otro país.
- No atribuyas vigencia si la ficha dice que no está declarada.
- Español sobrio, párrafos cortos, sin adornos.`;

function sourceBlock(instruments: Instrument[]): string {
  if (!instruments.length) {
    return "FUENTES VERIFICADAS: ninguna. El buscador de la BACN no aportó una ficha utilizable para esta consulta.";
  }
  return instruments
    .map((item, index) =>
      [
        `[${index + 1}] ${item.title}`,
        `URL: ${item.url}`,
        `Promulgación según la ficha: ${item.promulgated ?? "no consta"}`,
        `Vigencia: ${item.vigenciaNote}`,
        "EXTRACTO:",
        item.excerpt,
      ].join("\n"),
    )
    .join("\n\n");
}

export const searchNorms = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const query = clip(typeof data === "object" && data && "q" in data ? String((data as { q: unknown }).q ?? "") : "", 180);
    if (query.length < 2) {
      return { ok: false as const, error: "Escriba al menos 2 caracteres. No se busca con el campo vacío." };
    }
    try {
      const hits = await searchBacn(query, 12);
      return {
        ok: true as const,
        query,
        searchedAt: new Date().toISOString(),
        engine: "BACN · buscar.php",
        openOnSource: `https://www.bacn.gov.py/buscar/buscar?s=${encodeURIComponent(query)}`,
        hits,
        notice: hits.length
          ? "Listado tomado del buscador público de la BACN. El texto oficial está en cada ficha."
          : "La BACN no devolvió coincidencias. No se agregan normas de otra fuente.",
      };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo consultar la BACN." };
    }
  });

export const openInstrument = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const raw = typeof data === "object" && data && "url" in data ? String((data as { url: unknown }).url ?? "") : "";
    try {
      const instrument = await readInstrument(raw);
      return { ok: true as const, instrument };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo leer la ficha." };
    }
  });

export const askLexia = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const rawMessages =
      typeof data === "object" && data && "messages" in data && Array.isArray((data as { messages: unknown }).messages)
        ? (data as { messages: { role?: unknown; content?: unknown }[] }).messages
        : [];
    const messages = rawMessages
      .filter((item) => item.role === "user" || item.role === "assistant")
      .slice(-6)
      .map((item) => ({
        role: item.role as "user" | "assistant",
        content: clip(String(item.content ?? ""), 1500),
      }))
      .filter((item) => item.content.length > 0);
    const last = messages[messages.length - 1];
    if (!last || last.role !== "user") {
      return { ok: false as const, error: "Falta la consulta." };
    }
    try {
      const hits = await searchBacn(last.content.slice(0, 180), 8);
      const laws = hits.filter((hit) => hit.category.toLowerCase().includes("leyes")).slice(0, 2);
      const instruments: Instrument[] = [];
      for (const law of laws) {
        try {
          instruments.push(await readInstrument(law.url));
        } catch {
          /* una ficha caída no autoriza a inventar su texto */
        }
      }
      const portals = [
        `Búsqueda BACN: https://www.bacn.gov.py/buscar/buscar?s=${encodeURIComponent(last.content.slice(0, 120))}`,
        "Jurisprudencia CSJ: https://www.csj.gov.py/jurisprudencia/",
        "Poder Judicial: https://www.pj.gov.py/",
        "Congreso: https://www.congreso.gov.py/",
        "SILpy: https://silpy.congreso.gov.py/",
        "Gaceta Oficial: http://www.gacetaoficial.gov.py/",
      ].join("\n");
      const text = await askModel([
        { role: "system", content: SYSTEM },
        ...messages.slice(0, -1).map((item) => ({ role: item.role, content: item.content.slice(0, 800) })),
        {
          role: "user",
          content: `${last.content}\n\n${sourceBlock(instruments)}\n\nENLACES DE PORTALES (no son citas normativas):\n${portals}`,
        },
      ]);
      return {
        ok: true as const,
        text,
        sources: instruments.map((item) => ({
          title: item.title,
          url: item.url,
          promulgated: item.promulgated,
          vigenciaNote: item.vigenciaNote,
        })),
        searched: hits.length,
        openOnSource: `https://www.bacn.gov.py/buscar/buscar?s=${encodeURIComponent(last.content.slice(0, 120))}`,
        warning: instruments.length
          ? "La respuesta solo puede apoyarse en las fichas listadas. Contraste el extracto con el enlace."
          : "No se abrió una ficha utilizable. Si el texto afirma una norma, descártelo: no está verificado.",
      };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo consultar." };
    }
  });

export const draftWriting = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const bag = (typeof data === "object" && data ? data : {}) as Record<string, unknown>;
    const tipo = clip(String(bag.tipo ?? "Escrito"), 80);
    const hechos = String(bag.hechos ?? "").trim().slice(0, 4000);
    const pretension = clip(String(bag.pretension ?? ""), 800);
    const caratula = clip(String(bag.caratula ?? ""), 240);
    const juzgado = clip(String(bag.juzgado ?? ""), 240);
    const norma = clip(String(bag.norma ?? ""), 180);
    if (hechos.length < 40) {
      return { ok: false as const, error: "Describa los hechos con al menos 40 caracteres. El borrador no puede inventarlos." };
    }
    try {
      let instruments: Instrument[] = [];
      if (norma.length >= 2) {
        const hits = await searchBacn(norma, 6);
        const law = hits.find((hit) => hit.category.toLowerCase().includes("leyes"));
        if (law) {
          try {
            instruments = [await readInstrument(law.url)];
          } catch {
            instruments = [];
          }
        }
      }
      const text = await askModel([
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content: `Redactá un borrador de ${tipo} para la práctica paraguaya, en formato sobrio.
Usá exclusivamente estos datos del abogado:
Carátula: ${caratula || "no indicada"}
Juzgado o sede: ${juzgado || "no indicado"}
Hechos (no agregues otros): ${hechos}
Pretensión: ${pretension || "no indicada"}
Si falta un dato, escribí "[dato no aportado]". No inventes nombres, montos, fechas ni normas.
En el apartado de derecho, citá solo el extracto verificado. Si no hay fuente, escribí "Derecho: no verificado en las fuentes consultadas."
Cerrá con una lista "Verificar antes de presentar".
${sourceBlock(instruments)}`,
        },
      ]);
      return {
        ok: true as const,
        text,
        sources: instruments.map((item) => ({ title: item.title, url: item.url })),
        warning:
          "Borrador de trabajo. No está firmado, no es una presentación y no reemplaza la revisión del texto oficial.",
      };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo redactar." };
    }
  });

export const analyzeDocument = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const bag = (typeof data === "object" && data ? data : {}) as Record<string, unknown>;
    const texto = String(bag.texto ?? "").trim().slice(0, 8000);
    const tema = clip(String(bag.tema ?? ""), 180);
    if (texto.length < 40) {
      return { ok: false as const, error: "Pegue el texto a leer (mínimo 40 caracteres)." };
    }
    try {
      let instruments: Instrument[] = [];
      if (tema.length >= 2) {
        const hits = await searchBacn(tema, 6);
        const law = hits.find((hit) => hit.category.toLowerCase().includes("leyes"));
        if (law) {
          try {
            instruments = [await readInstrument(law.url)];
          } catch {
            instruments = [];
          }
        }
      }
      const text = await askModel([
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content: `Leé el documento pegado por el abogado. Extraé solo lo que está escrito: fechas, montos, partes nombradas, obligaciones y plazos literales. Citá el fragmento entre comillas.
No califiques jurídicamente si no hay FUENTES VERIFICADAS. Si las hay, relacioná únicamente lo que el extracto dice, con su enlace.
Tema de búsqueda indicado por el abogado: ${tema || "ninguno"}
DOCUMENTO:
${texto}
${sourceBlock(instruments)}`,
        },
      ]);
      return {
        ok: true as const,
        text,
        sources: instruments.map((item) => ({ title: item.title, url: item.url })),
        warning: "Lectura asistida del texto pegado. No es un dictamen ni una pericia.",
      };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo leer el documento." };
    }
  });

export const explainExcerpt = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const bag = (typeof data === "object" && data ? data : {}) as Record<string, unknown>;
    const titulo = clip(String(bag.titulo ?? ""), 240);
    const url = String(bag.url ?? "");
    const excerpt = String(bag.excerpt ?? "").trim().slice(0, 4000);
    if (!titulo || excerpt.length < 20) {
      return { ok: false as const, error: "No hay extracto oficial para explicar." };
    }
    try {
      assertBacn(url);
      const text = await askModel([
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content: `Explicá en castellano llano, para un abogado, solo este extracto. No agregues artículos que no figuren.
Título: ${titulo}
URL: ${url}
EXTRACTO:
${excerpt}`,
        },
      ]);
      return { ok: true as const, text, source: { title: titulo, url } };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : "No se pudo explicar el extracto." };
    }
  });

const PROBES: Record<string, string> = {
  bacn: "https://www.bacn.gov.py/robots.txt",
  congreso: "https://www.congreso.gov.py/",
  silpy: "https://silpy.congreso.gov.py/",
  csj: "https://www.csj.gov.py/jurisprudencia/",
  pj: "https://www.pj.gov.py/",
  gaceta: "https://www.gacetaoficial.gov.py/",
};

function asIso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value) return value;
  return null;
}

export const listPortals = createServerFn({ method: "GET" }).handler(async () => {
  const sql = await getSql();
  const portals = await sql<{
    id: string;
    name: string;
    institution: string;
    url: string;
    role: string;
    access_note: string;
    robots_policy: string;
  }>`select id, name, institution, url, role, access_note, robots_policy from source_portals order by sort_order`;
  const checks = await sql<{
    portal_id: string;
    checked_at: unknown;
    http_status: number | null;
    reachable: boolean;
    note: string;
  }>`select distinct on (portal_id) portal_id, checked_at, http_status, reachable, note
     from source_checks order by portal_id, checked_at desc`;
  const byId = new Map(checks.map((row) => [row.portal_id, row]));
  const items: PortalStatus[] = portals.map((portal) => {
    const check = byId.get(portal.id);
    return {
      id: portal.id,
      name: portal.name,
      institution: portal.institution,
      url: portal.url,
      role: portal.role,
      accessNote: portal.access_note,
      robotsPolicy: portal.robots_policy,
      httpStatus: check?.http_status ?? null,
      reachable: check ? Boolean(check.reachable) : null,
      checkedAt: check ? asIso(check.checked_at) : null,
      note: check?.note ?? null,
    };
  });
  return { ok: true as const, items };
});

export const verifyPortals = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async () => {
    const sql = await getSql();
    const notes: { id: string; reachable: boolean; note: string }[] = [];
    for (const [id, url] of Object.entries(PROBES)) {
      const res = await fetchText(url, 8000);
      const reachable = res.ok;
      const note = reachable
        ? `Respuesta HTTP ${res.status} al consultar ${url}.`
        : res.error
          ? `No verificable ahora: ${res.error}. No se reproduce contenido de este portal.`
          : `No verificable ahora: HTTP ${res.status}. No se reproduce contenido de este portal.`;
      await sql`insert into source_checks (portal_id, http_status, reachable, note)
        values (${id}, ${res.status || null}, ${reachable}, ${note.slice(0, 280)})`;
      notes.push({ id, reachable, note });
    }
    return { ok: true as const, checkedAt: new Date().toISOString(), notes };
  });
