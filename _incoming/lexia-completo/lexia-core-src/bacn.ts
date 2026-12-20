/**
 * LexIA Paraguay — BACN Integration Layer
 * Fuente oficial prioritaria: Biblioteca y Archivo Central del Congreso Nacional
 * https://www.bacn.gov.py
 *
 * Reglas estrictas:
 * - Solo datos provenientes de BACN
 * - Siempre incluir enlace a la fuente original
 * - Nunca inventar artículos, fechas ni vigencia
 * - Si no se puede verificar, declararlo explícitamente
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
  vigenciaNote: string; // texto honesto sobre el estado
  rawHtmlLength: number;
  fetchedAt: string;
};

const BACN_BASE = "https://www.bacn.gov.py";
const SEARCH_JSON = `${BACN_BASE}/buscar.php?j=si&s=`;
const USER_AGENT =
  "LexIA-Paraguay/1.0 (legal research tool; respectful access; contact via app)";

/** Timeout y límites de seguridad */
const FETCH_TIMEOUT_MS = 12_000;
const MAX_RESULTS = 15;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("Timeout al consultar BACN")), ms)
    ),
  ]);
}

/**
 * Genera un slug aproximado a partir del título (fallback).
 * BACN usa slugs largos; cuando no tenemos el exacto, usamos el id + título normalizado.
 */
function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

/**
 * Construye la URL canónica de una ficha BACN.
 * Preferimos el patrón real observado: /leyes-paraguayas/{id}/{slug}
 */
export function buildInstrumentUrl(id: string, title: string): string {
  const slug = slugify(title);
  return `${BACN_BASE}/leyes-paraguayas/${id}/${slug}`;
}

/**
 * Búsqueda oficial en BACN vía endpoint JSON público.
 * Retorna solo resultados reales; nunca inventa.
 */
export async function searchBacn(
  query: string,
  limit = MAX_RESULTS
): Promise<{ ok: true; results: NormHit[] } | { ok: false; error: string }> {
  const q = query.trim();
  if (q.length < 2) {
    return { ok: false, error: "La consulta debe tener al menos 2 caracteres." };
  }

  try {
    const url = SEARCH_JSON + encodeURIComponent(q);
    const res = await withTimeout(
      fetch(url, {
        headers: {
          Accept: "application/json, text/plain, */*",
          "User-Agent": USER_AGENT,
        },
      }),
      FETCH_TIMEOUT_MS
    );

    if (!res.ok) {
      return {
        ok: false,
        error: `BACN respondió HTTP ${res.status}. Intente más tarde.`,
      };
    }

    const data = (await res.json()) as Array<{
      titulo_documento?: string;
      nombre_categoria?: string;
      id_documento?: string;
    }>;

    if (!Array.isArray(data)) {
      return {
        ok: false,
        error: "Formato inesperado de respuesta de BACN.",
      };
    }

    const results: NormHit[] = data
      .filter((item) => item.id_documento && item.titulo_documento)
      .slice(0, limit)
      .map((item) => {
        const id = String(item.id_documento);
        const title = String(item.titulo_documento).trim();
        return {
          id,
          title,
          category: item.nombre_categoria?.trim() || "Leyes Paraguayas",
          url: buildInstrumentUrl(id, title),
          source: "BACN" as const,
        };
      });

    return { ok: true, results };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Error de red";
    return {
      ok: false,
      error: `No se pudo consultar BACN: ${msg}. Verifique conexión o intente más tarde.`,
    };
  }
}

/**
 * Extrae texto plano legible de HTML (sin dependencias externas).
 */
function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&deg;/g, "°")
    .replace(/&aacute;/g, "á")
    .replace(/&eacute;/g, "é")
    .replace(/&iacute;/g, "í")
    .replace(/&oacute;/g, "ó")
    .replace(/&uacute;/g, "ú")
    .replace(/&ntilde;/g, "ñ")
    .replace(/&Ntilde;/g, "Ñ")
    .replace(/&quot;/g, '"')
    .replace(/&#?\w+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Inferencia honesta de vigencia a partir del título y texto disponible.
 * Nunca afirma "vigente" sin evidencia; prefiere lenguaje cauteloso.
 */
function inferVigenciaNote(title: string, text: string): string {
  const t = (title + " " + text).toLowerCase();

  if (
    t.includes("deroga") ||
    t.includes("queda derogada") ||
    t.includes("se deroga")
  ) {
    return "El texto menciona derogaciones. Verifique el estado actual en la ficha oficial y normas posteriores.";
  }
  if (
    t.includes("modifica") ||
    t.includes("amplía") ||
    t.includes("modificación")
  ) {
    return "Norma modificatoria o que amplía otra. Consulte el texto consolidado y leyes posteriores en BACN.";
  }
  if (t.includes("código") || t.includes("codigo")) {
    return "Código o texto base. Puede haber sido modificado por leyes posteriores. Verifique consolidado oficial.";
  }

  return "Estado de vigencia no determinado automáticamente. Consulte la ficha oficial de BACN y la Gaceta Oficial para confirmar vigencia actual.";
}

/**
 * Obtiene el detalle de un instrumento desde BACN.
 * Si la URL exacta falla, intenta variantes conocidas.
 */
export async function getInstrument(
  id: string,
  titleHint?: string
): Promise<
  { ok: true; data: InstrumentDetail } | { ok: false; error: string }
> {
  const candidates: string[] = [];

  if (titleHint) {
    candidates.push(buildInstrumentUrl(id, titleHint));
  }
  // Variantes frecuentes observadas
  candidates.push(
    `${BACN_BASE}/leyes-paraguayas/${id}/leyes-paraguayas`,
    `${BACN_BASE}/leyes-paraguayas/${id}/`
  );

  let lastError = "No se pudo recuperar el documento.";

  for (const url of candidates) {
    try {
      const res = await withTimeout(
        fetch(url, {
          headers: {
            Accept: "text/html",
            "User-Agent": USER_AGENT,
          },
          redirect: "follow",
        }),
        FETCH_TIMEOUT_MS
      );

      if (!res.ok) {
        lastError = `HTTP ${res.status} en ${url}`;
        continue;
      }

      const html = await res.text();
      if (
        html.includes("Página no encontrada") ||
        html.includes("Página no encontrada") ||
        html.length < 800
      ) {
        lastError = "Página no encontrada o vacía.";
        continue;
      }

      const text = htmlToText(html);
      const titleMatch =
        html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() ||
        titleHint ||
        `Documento ${id}`;

      // Fecha de publicación si aparece en JSON-LD o meta
      const dateMatch =
        html.match(/"datePublished"\s*:\s*"([^"]+)"/) ||
        html.match(/datePublished["\s:]+([0-9]{4}-[0-9]{2}-[0-9]{2})/);

      const publishedAt = dateMatch?.[1];

      // Extracto: primeros ~600 caracteres del cuerpo útil
      const excerpt = text.slice(0, 700).trim() + (text.length > 700 ? "…" : "");

      const detail: InstrumentDetail = {
        id,
        title: titleMatch.replace(/\s+/g, " "),
        url: res.url || url,
        source: "BACN",
        excerpt,
        publishedAt,
        vigenciaNote: inferVigenciaNote(titleMatch, text),
        rawHtmlLength: html.length,
        fetchedAt: new Date().toISOString(),
      };

      return { ok: true, data: detail };
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Error de red";
    }
  }

  return {
    ok: false,
    error: `No se pudo obtener el instrumento ${id} desde BACN. ${lastError}. Abra el enlace de búsqueda y consulte la ficha oficial.`,
  };
}

/**
 * Catálogo de portales oficiales de referencia (solo enlaces, sin scraping agresivo).
 */
export const OFFICIAL_PORTALS = [
  {
    name: "BACN — Leyes Paraguayas",
    url: "https://www.bacn.gov.py/leyes-paraguayas",
    role: "Normativa principal (textos de leyes)",
  },
  {
    name: "BACN — Búsqueda",
    url: "https://www.bacn.gov.py/buscar/buscar",
    role: "Buscador oficial de la Biblioteca del Congreso",
  },
  {
    name: "Congreso Nacional",
    url: "https://www.congreso.gov.py",
    role: "Poder Legislativo",
  },
  {
    name: "Corte Suprema de Justicia",
    url: "https://www.pj.gov.py",
    role: "Poder Judicial / jurisprudencia (acceso web)",
  },
  {
    name: "Gaceta Oficial",
    url: "https://www.gacetaoficial.gov.py",
    role: "Publicación oficial (verificar disponibilidad actual)",
  },
] as const;
