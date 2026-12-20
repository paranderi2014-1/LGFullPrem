/**
 * LexIA Paraguay — Cliente BACN (server-side)
 * Sin CORS, con timeouts y allowlist de hosts.
 */

export type NormHit = {
  id: string;
  title: string;
  category: string;
  url: string;
  source: "BACN";
};

export type InstrumentDetail = {
  id: string;
  title: string;
  url: string;
  source: "BACN";
  excerpt: string;
  publishedAt?: string;
  vigenciaNote: string;
  fetchedAt: string;
};

const BACN_BASE = "https://www.bacn.gov.py";
const SEARCH_JSON = `${BACN_BASE}/buscar.php?j=si&s=`;
const USER_AGENT =
  "LexIA-Paraguay/1.0 (+legal research; respectful; server-side)";
const FETCH_TIMEOUT_MS = 14_000;
const ALLOWED_HOSTS = new Set(["www.bacn.gov.py", "bacn.gov.py"]);

function assertAllowed(urlStr: string) {
  const u = new URL(urlStr);
  if (!ALLOWED_HOSTS.has(u.hostname)) {
    throw new Error(`Host no permitido: ${u.hostname}`);
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  ms = FETCH_TIMEOUT_MS
): Promise<Response> {
  assertAllowed(url);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, {
      ...init,
      signal: ctrl.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: (init.headers as Record<string, string>)?.Accept || "*/*",
        ...(init.headers || {}),
      },
    });
  } finally {
    clearTimeout(t);
  }
}

function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 90);
}

export function buildInstrumentUrl(id: string, title: string): string {
  return `${BACN_BASE}/leyes-paraguayas/${id}/${slugify(title)}`;
}

export async function searchBacn(
  query: string,
  limit = 12
): Promise<{ ok: true; results: NormHit[] } | { ok: false; error: string }> {
  const q = query.trim();
  if (q.length < 2) {
    return { ok: false, error: "La consulta debe tener al menos 2 caracteres." };
  }
  try {
    const res = await fetchWithTimeout(SEARCH_JSON + encodeURIComponent(q), {
      headers: { Accept: "application/json, text/plain, */*" },
    });
    if (!res.ok) {
      return { ok: false, error: `BACN HTTP ${res.status}` };
    }
    const data = (await res.json()) as Array<{
      titulo_documento?: string;
      nombre_categoria?: string;
      id_documento?: string;
    }>;
    if (!Array.isArray(data)) {
      return { ok: false, error: "Formato inesperado de BACN." };
    }
    const results: NormHit[] = data
      .filter((i) => i.id_documento && i.titulo_documento)
      .slice(0, limit)
      .map((i) => {
        const id = String(i.id_documento);
        const title = String(i.titulo_documento).trim();
        return {
          id,
          title,
          category: i.nombre_categoria?.trim() || "Leyes Paraguayas",
          url: buildInstrumentUrl(id, title),
          source: "BACN" as const,
        };
      });
    return { ok: true, results };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Error de red";
    return { ok: false, error: `BACN: ${msg}` };
  }
}

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&deg;/g, "°")
    .replace(/&aacute;/gi, "á")
    .replace(/&eacute;/gi, "é")
    .replace(/&iacute;/gi, "í")
    .replace(/&oacute;/gi, "ó")
    .replace(/&uacute;/gi, "ú")
    .replace(/&ntilde;/gi, "ñ")
    .replace(/&#?\w+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function inferVigenciaNote(title: string, text: string): string {
  const t = (title + " " + text).toLowerCase();
  if (/deroga|queda derogada|se deroga/.test(t)) {
    return "El texto menciona derogaciones. Verifique estado actual y normas posteriores en BACN/Gaceta.";
  }
  if (/modifica|ampl[ií]a|modificaci[oó]n/.test(t)) {
    return "Norma modificatoria o que amplía otra. Consulte texto consolidado y leyes posteriores.";
  }
  if (/c[oó]digo/.test(t)) {
    return "Código o texto base. Puede haber sido modificado. Verifique consolidado oficial en BACN.";
  }
  return "Estado de vigencia no determinado automáticamente. Confirme en ficha BACN y Gaceta Oficial.";
}

export async function getInstrument(
  id: string,
  titleHint?: string
): Promise<
  { ok: true; data: InstrumentDetail } | { ok: false; error: string }
> {
  const candidates: string[] = [];
  if (titleHint) candidates.push(buildInstrumentUrl(id, titleHint));
  candidates.push(
    `${BACN_BASE}/leyes-paraguayas/${id}/leyes-paraguayas`,
    `${BACN_BASE}/leyes-paraguayas/${id}/`
  );

  let lastError = "No se pudo recuperar el documento.";

  for (const url of candidates) {
    try {
      const res = await fetchWithTimeout(url, {
        headers: { Accept: "text/html" },
        redirect: "follow",
      });
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        continue;
      }
      const html = await res.text();
      if (html.includes("Página no encontrada") || html.length < 800) {
        lastError = "Página no encontrada o vacía.";
        continue;
      }
      const text = htmlToText(html);
      const titleMatch =
        html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ||
        titleHint ||
        `Documento ${id}`;
      const dateMatch =
        html.match(/"datePublished"\s*:\s*"([^"]+)"/) ||
        html.match(/datePublished["\s:]+([0-9]{4}-[0-9]{2}-[0-9]{2})/);

      return {
        ok: true,
        data: {
          id,
          title: titleMatch.replace(/\s+/g, " "),
          url: res.url || url,
          source: "BACN",
          excerpt: text.slice(0, 900) + (text.length > 900 ? "…" : ""),
          publishedAt: dateMatch?.[1],
          vigenciaNote: inferVigenciaNote(titleMatch, text),
          fetchedAt: new Date().toISOString(),
        },
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Error de red";
    }
  }
  return {
    ok: false,
    error: `Instrumento ${id}: ${lastError}. Consulte la ficha en BACN.`,
  };
}
