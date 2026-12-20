import { useState } from "react";
import { ErrorLine, Intro, Notice } from "@/components/chrome";
import { explainExcerpt, openInstrument, searchNorms, type Instrument, type NormHit } from "@/lib/legal.functions";
import { useStudio } from "@/lib/studio";

const CANON = [
  {
    label: "Constitución de la República del Paraguay",
    url: "https://www.bacn.gov.py/leyes-paraguayas/9580/constitucion-de-la-republica-del-paraguay",
  },
  {
    label: "Ley Nº 1337 / Código Procesal Civil",
    url: "https://www.bacn.gov.py/leyes-paraguayas/3038/ley-n-1337-codigo-procesal-civil-br",
  },
  {
    label: "Ley Nº 213 / Código del Trabajo",
    url: "https://www.bacn.gov.py/leyes-paraguayas/2608/ley-n-213-establece-el-codigo-del-trabajo-br",
  },
];

function Ficha({ item }: { item: Instrument }) {
  const [explain, setExplain] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <article className="panel stack">
      <div>
        <span className="pill">BACN</span>
        <h2 style={{ margin: "0.4rem 0" }}>{item.title}</h2>
        <p className="note">
          Promulgación según la ficha: {item.promulgated ?? "no consta"}. Leído el {new Date(item.fetchedAt).toLocaleString("es-PY")}.
        </p>
        <p className="note">{item.vigenciaNote}</p>
      </div>
      <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.6 }}>{item.excerpt}</p>
      {item.warnings.map((warning) => (
        <Notice key={warning}>{warning}</Notice>
      ))}
      <div className="row">
        <a className="btn-primary" href={item.url} target="_blank" rel="noreferrer">
          Abrir ficha oficial
        </a>
        <button
          type="button"
          className="btn-ghost"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError(null);
            void explainExcerpt({ data: { titulo: item.title, url: item.url, excerpt: item.excerpt } })
              .then((result) => {
                if (!result.ok) setError(result.error);
                else setExplain(result.text);
              })
              .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Error"))
              .finally(() => setBusy(false));
          }}
        >
          {busy ? "Leyendo el extracto…" : "Explicar solo este extracto"}
        </button>
      </div>
      <ErrorLine>{error}</ErrorLine>
      {explain ? <p style={{ whiteSpace: "pre-wrap" }}>{explain}</p> : null}
      {item.related.length ? (
        <div>
          <b>Normas cuyo título modifica, amplía o deroga y menciona el mismo número</b>
          {item.related.map((hit) => (
            <a key={hit.id} className="hit" href={hit.url} target="_blank" rel="noreferrer">
              <b>{hit.title}</b>
              <span className="note">{hit.category}</span>
            </a>
          ))}
        </div>
      ) : (
        <Notice>No aparecieron, en esta búsqueda, otras fichas cuyo título diga que modifican o derogan este número.</Notice>
      )}
    </article>
  );
}

function HitList({
  hits,
  onOpen,
}: {
  hits: NormHit[];
  onOpen: (url: string) => void;
}) {
  if (!hits.length) return <Notice>Sin coincidencias en el listado recibido.</Notice>;
  return (
    <div>
      {hits.map((hit) => (
        <div key={hit.id} className="hit">
          <span className="pill">{hit.category}</span>
          <b>{hit.title}</b>
          <div className="row" style={{ marginTop: "0.45rem" }}>
            <button type="button" className="btn-ghost" onClick={() => onOpen(hit.url)}>
              Leer extracto
            </button>
            <a className="btn-ghost" href={hit.url} target="_blank" rel="noreferrer">
              Ficha oficial
            </a>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ResearchView() {
  const addTrace = useStudio((s) => s.addTrace);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openUrl, setOpenUrl] = useState<string | null>(null);
  const [hits, setHits] = useState<NormHit[]>([]);
  const [ficha, setFicha] = useState<Instrument | null>(null);

  async function search(query = q) {
    setBusy(true);
    setError(null);
    setFicha(null);
    try {
      const result = await searchNorms({ data: { q: query } });
      if (!result.ok) {
        setError(result.error);
        addTrace({ kind: "búsqueda", query, status: "error", detail: result.error });
        setHits([]);
        return;
      }
      setHits(result.hits);
      setNotice(result.notice);
      setOpenUrl(result.openOnSource);
      addTrace({
        kind: "búsqueda",
        query,
        status: result.hits.length ? "ok" : "aviso",
        detail: `${result.hits.length} fichas · ${result.engine}`,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function open(url: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await openInstrument({ data: { url } });
      if (!result.ok) {
        setError(result.error);
        addTrace({ kind: "ficha", query: url, status: "error", detail: result.error });
        return;
      }
      setFicha(result.instrument);
      addTrace({ kind: "ficha", query: result.instrument.title, status: "ok", detail: result.instrument.url });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <Intro
        kicker="Investigación"
        title="Buscar en Leyes Paraguayas."
        lede="El listado sale del buscador público de la Biblioteca y Archivo Central del Congreso. No se mezclan normas de otro origen."
      />
      <form
        className="panel row"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <label className="lbl">
          Consulta
          <input className="field" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Ej. código procesal civil" />
        </label>
        <button className="btn-primary" type="submit" disabled={busy}>
          {busy ? "Consultando…" : "Buscar en la BACN"}
        </button>
      </form>
      <ErrorLine>{error}</ErrorLine>
      {notice ? <Notice>{notice}</Notice> : null}
      {openUrl ? (
        <a href={openUrl} target="_blank" rel="noreferrer">
          Abrir esta misma búsqueda en bacn.gov.py
        </a>
      ) : null}
      <HitList hits={hits} onOpen={(url) => void open(url)} />
      {ficha ? <Ficha item={ficha} /> : null}
    </div>
  );
}

export function LibraryView() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ficha, setFicha] = useState<Instrument | null>(null);
  const [hits, setHits] = useState<NormHit[]>([]);

  async function open(url: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await openInstrument({ data: { url } });
      if (!result.ok) setError(result.error);
      else setFicha(result.instrument);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <Intro
        kicker="Biblioteca"
        title="Fichas que se vuelven a leer."
        lede="Estos tres enlaces fueron confirmados en el portal de la BACN. El texto se descarga al abrirlos, para no guardar una copia que envejezca en silencio."
      />
      <div className="cards-3">
        {CANON.map((item) => (
          <button key={item.url} type="button" className="card" onClick={() => void open(item.url)} disabled={busy}>
            <div className="card-photo">
              <img src="/media/library.jpg" alt="" />
            </div>
            <div className="card-body">
              <h3>{item.label}</h3>
              <p>Abrir extracto desde la ficha oficial.</p>
            </div>
          </button>
        ))}
      </div>
      <button
        type="button"
        className="btn-ghost"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void searchNorms({ data: { q: "codigo civil" } })
            .then((result) => {
              if (!result.ok) setError(result.error);
              else setHits(result.hits);
            })
            .finally(() => setBusy(false));
        }}
      >
        Buscar partes del Código Civil en la BACN
      </button>
      <ErrorLine>{error}</ErrorLine>
      <HitList hits={hits} onOpen={(url) => void open(url)} />
      {ficha ? <Ficha item={ficha} /> : null}
    </div>
  );
}

export function JurisView() {
  const [q, setQ] = useState("");
  return (
    <div className="stack">
      <Intro
        kicker="Corte Suprema de Justicia"
        title="La jurisprudencia se busca en la Corte."
        lede="El Sistema de Información de la Jurisprudencia publica los fallos de las Salas desde 1995. Su buscador corre dentro del sitio oficial y no expone, para esta integración, un resultado verificable que se pueda copiar sin inventar la cita."
      />
      <form
        className="panel stack"
        onSubmit={(event) => {
          event.preventDefault();
          window.open("https://www.csj.gov.py/jurisprudencia/", "_blank", "noopener,noreferrer");
        }}
      >
        <label className="lbl">
          Términos que va a usar en el portal
          <input className="field" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Anote el término y llévelo al formulario oficial" />
        </label>
        <Notice>
          No se arma una URL con parámetros no publicados. El botón abre el inicio del buscador. Pegue allí {q ? `«${q}»` : "su término"}.
        </Notice>
        <button className="btn-primary" type="submit">
          Abrir jurisprudencia.csj.gov.py
        </button>
        <a href="https://www.pj.gov.py/" target="_blank" rel="noreferrer">
          Poder Judicial
        </a>
      </form>
    </div>
  );
}

export function AcademyView() {
  return (
    <div className="stack">
      <Intro
        kicker="Academia"
        title="Leer la fuente, no un resumen huérfano."
        lede="El recorrido abre las mismas fichas de la biblioteca. La explicación, si la pide, se limita al extracto descargado."
      />
      <LibraryView />
    </div>
  );
}
