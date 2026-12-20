import { useEffect, useMemo, useState } from "react";
import { ErrorLine, Intro, Notice } from "@/components/chrome";
import { analyzeDocument, draftWriting, listPortals, verifyPortals, type PortalStatus } from "@/lib/legal.functions";
import { computeDeadline, formatGuarani, formatLongDate } from "@/lib/plazo";
import { downloadText, sha256Hex, useStudio } from "@/lib/studio";

export function PlazosView() {
  const cases = useStudio((s) => s.cases);
  const addDeadline = useStudio((s) => s.addDeadline);
  const [start, setStart] = useState("");
  const [days, setDays] = useState(5);
  const [mode, setMode] = useState<"corridos" | "habiles">("habiles");
  const [excludeStart, setExcludeStart] = useState(true);
  const [roll, setRoll] = useState(false);
  const [holiday, setHoliday] = useState("");
  const [holidays, setHolidays] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [caseId, setCaseId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const result = useMemo(() => {
    if (!start) return null;
    return computeDeadline({ start, days, mode, excludeStart, holidays, rollToBusinessDay: roll });
  }, [start, days, mode, excludeStart, holidays, roll]);

  return (
    <div className="stack">
      <Intro
        kicker="Plazos"
        title="Cómputo que usted parametriza."
        lede="La herramienta suma días. No cita un artículo del Código Procesal Civil: ese texto se lee en la ficha de la BACN. Los feriados judiciales no vienen precargados."
      />
      <div className="panel stack">
        <div className="row">
          <label className="lbl">
            Fecha inicial
            <input className="field" type="date" value={start} onChange={(event) => setStart(event.target.value)} />
          </label>
          <label className="lbl">
            Cantidad de días
            <input className="field" type="number" min={1} max={3650} value={days} onChange={(event) => setDays(Number(event.target.value))} />
          </label>
          <label className="lbl">
            Modo
            <select className="select" value={mode} onChange={(event) => setMode(event.target.value as "corridos" | "habiles")}>
              <option value="habiles">Hábiles (lun–vie, menos feriados cargados)</option>
              <option value="corridos">Corridos</option>
            </select>
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={excludeStart} onChange={(event) => setExcludeStart(event.target.checked)} />
          Excluir el día inicial (parámetro de la herramienta, no una regla citada)
        </label>
        <label className="check">
          <input type="checkbox" checked={roll} onChange={(event) => setRoll(event.target.checked)} />
          Si el vencimiento cae en sábado, domingo o feriado cargado, correrlo al día siguiente
        </label>
        <div className="row">
          <label className="lbl">
            Feriado o inhábil
            <input className="field" type="date" value={holiday} onChange={(event) => setHoliday(event.target.value)} />
          </label>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              if (!holiday || holidays.includes(holiday)) return;
              setHolidays([...holidays, holiday].sort());
              setHoliday("");
            }}
          >
            Agregar fecha
          </button>
        </div>
        <Notice>
          Calendario del Poder Judicial:{" "}
          <a href="https://www.pj.gov.py/" target="_blank" rel="noreferrer">
            pj.gov.py
          </a>
          . Ficha del Código Procesal Civil en la biblioteca.
        </Notice>
        {holidays.length ? (
          <div className="row">
            {holidays.map((item) => (
              <button key={item} type="button" className="chip" onClick={() => setHolidays(holidays.filter((day) => day !== item))}>
                {formatLongDate(item)} · quitar
              </button>
            ))}
          </div>
        ) : null}
        <ErrorLine>{error}</ErrorLine>
        {result && "error" in result ? <ErrorLine>{result.error}</ErrorLine> : null}
        {result && "due" in result ? (
          <div className="stack">
            <h2>Vence el {formatLongDate(result.due)}</h2>
            {result.warning ? <Notice>{result.warning}</Notice> : null}
            <p className="note">
              Días contados: {result.counted.length}. Días salteados: {result.skipped.length}.
            </p>
            <div className="row">
              <label className="lbl">
                Título para la agenda
                <input className="field" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ej. Contestación" />
              </label>
              <label className="lbl">
                Causa
                <select className="select" value={caseId} onChange={(event) => setCaseId(event.target.value)}>
                  <option value="">Sin causa</option>
                  {cases.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.caratula}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  if (!title.trim()) {
                    setError("Ponga un título para guardar el vencimiento.");
                    return;
                  }
                  addDeadline({
                    title: title.trim(),
                    start,
                    days,
                    mode,
                    due: result.due,
                    caseId: caseId || null,
                  });
                  setError(null);
                  setTitle("");
                }}
              >
                Guardar en la agenda
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function CasesView() {
  const cases = useStudio((s) => s.cases);
  const clients = useStudio((s) => s.clients);
  const members = useStudio((s) => s.members);
  const addCase = useStudio((s) => s.addCase);
  const updateCase = useStudio((s) => s.updateCase);
  const removeCase = useStudio((s) => s.removeCase);
  const addActuacion = useStudio((s) => s.addActuacion);
  const [selected, setSelected] = useState<string | null>(cases[0]?.id ?? null);
  const [caratula, setCaratula] = useState("");
  const [materia, setMateria] = useState("");
  const [juzgado, setJuzgado] = useState("");
  const [fecha, setFecha] = useState("");
  const [texto, setTexto] = useState("");
  const current = cases.find((item) => item.id === selected) ?? null;

  return (
    <div className="stack">
      <Intro
        kicker="Expedientes"
        title="Causas del estudio, en este navegador."
        lede="No se envían a la base compartida. Quien use el mismo dispositivo puede verlas. Exporte o borre desde Fuentes."
      />
      <form
        className="panel row"
        onSubmit={(event) => {
          event.preventDefault();
          if (caratula.trim().length < 3) return;
          addCase({
            caratula: caratula.trim(),
            materia: materia.trim(),
            juzgado: juzgado.trim(),
            clienteId: null,
            memberId: null,
            estado: "En estudio",
            notas: "",
          });
          setCaratula("");
          setMateria("");
          setJuzgado("");
        }}
      >
        <label className="lbl">
          Carátula
          <input className="field" value={caratula} onChange={(e) => setCaratula(e.target.value)} required />
        </label>
        <label className="lbl">
          Materia
          <input className="field" value={materia} onChange={(e) => setMateria(e.target.value)} placeholder="Etiqueta interna" />
        </label>
        <label className="lbl">
          Juzgado
          <input className="field" value={juzgado} onChange={(e) => setJuzgado(e.target.value)} />
        </label>
        <button className="btn-primary" type="submit">
          Abrir causa
        </button>
      </form>
      <div className="split">
        <div className="stack">
          {cases.length === 0 ? <Notice>Todavía no hay causas.</Notice> : null}
          {cases.map((item) => (
            <button key={item.id} type="button" className={item.id === selected ? "list-btn on" : "list-btn"} onClick={() => setSelected(item.id)}>
              <b>{item.caratula}</b>
              <div className="note">{item.estado}</div>
            </button>
          ))}
        </div>
        {current ? (
          <div className="panel stack">
            <label className="lbl">
              Estado interno
              <select className="select" value={current.estado} onChange={(e) => updateCase(current.id, { estado: e.target.value })}>
                {["En estudio", "En trámite", "Audiencia", "Para resolver", "Archivado"].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <div className="row">
              <label className="lbl">
                Cliente
                <select className="select" value={current.clienteId ?? ""} onChange={(e) => updateCase(current.id, { clienteId: e.target.value || null })}>
                  <option value="">Sin ficha</option>
                  {clients.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="lbl">
                Responsable
                <select className="select" value={current.memberId ?? ""} onChange={(e) => updateCase(current.id, { memberId: e.target.value || null })}>
                  <option value="">Sin asignar</option>
                  {members.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="lbl">
              Notas
              <textarea className="area" value={current.notas} onChange={(e) => updateCase(current.id, { notas: e.target.value })} />
            </label>
            <h3>Actuaciones</h3>
            {current.actuaciones.map((item) => (
              <p key={item.id}>
                <b>{item.fecha || "sin fecha"}.</b> {item.texto}
              </p>
            ))}
            <div className="row">
              <label className="lbl">
                Fecha
                <input className="field" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
              </label>
              <label className="lbl">
                Actuación
                <input className="field" value={texto} onChange={(e) => setTexto(e.target.value)} />
              </label>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  if (!texto.trim()) return;
                  addActuacion(current.id, fecha, texto.trim());
                  setTexto("");
                }}
              >
                Anotar
              </button>
            </div>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                if (window.confirm("¿Borrar esta causa de este navegador?")) {
                  removeCase(current.id);
                  setSelected(null);
                }
              }}
            >
              Borrar causa
            </button>
          </div>
        ) : (
          <Notice>Seleccione una causa.</Notice>
        )}
      </div>
    </div>
  );
}

export function DraftView() {
  const addDraft = useStudio((s) => s.addDraft);
  const drafts = useStudio((s) => s.drafts);
  const removeDraft = useStudio((s) => s.removeDraft);
  const addTrace = useStudio((s) => s.addTrace);
  const [tipo, setTipo] = useState("Demanda");
  const [caratula, setCaratula] = useState("");
  const [juzgado, setJuzgado] = useState("");
  const [hechos, setHechos] = useState("");
  const [pretension, setPretension] = useState("");
  const [norma, setNorma] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  return (
    <div className="stack">
      <Intro
        kicker="Redacción"
        title="Borrador con los hechos que usted escribe."
        lede="Si indica una norma, se abre una ficha de la BACN. Lo que no esté en esa ficha no debe citarse. Revise el texto antes de usarlo."
      />
      <form
        className="panel stack"
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          setError(null);
          void draftWriting({ data: { tipo, caratula, juzgado, hechos, pretension, norma } })
            .then((result) => {
              if (!result.ok) {
                setError(result.error);
                addTrace({ kind: "borrador", query: tipo, status: "error", detail: result.error });
                return;
              }
              setBody(result.text);
              setWarning(result.warning);
              addTrace({ kind: "borrador", query: tipo, status: "ok", detail: result.sources.map((s) => s.title).join(" · ") || "sin ficha" });
            })
            .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Error"))
            .finally(() => setBusy(false));
        }}
      >
        <div className="row">
          <label className="lbl">
            Tipo
            <select className="select" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {["Demanda", "Contestación", "Alegato", "Contrato", "Dictamen", "Otro"].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="lbl">
            Carátula
            <input className="field" value={caratula} onChange={(e) => setCaratula(e.target.value)} />
          </label>
          <label className="lbl">
            Juzgado
            <input className="field" value={juzgado} onChange={(e) => setJuzgado(e.target.value)} />
          </label>
        </div>
        <label className="lbl">
          Hechos
          <textarea className="area" value={hechos} onChange={(e) => setHechos(e.target.value)} required />
        </label>
        <label className="lbl">
          Pretensión
          <textarea className="area" value={pretension} onChange={(e) => setPretension(e.target.value)} />
        </label>
        <label className="lbl">
          Norma a buscar en la BACN (opcional)
          <input className="field" value={norma} onChange={(e) => setNorma(e.target.value)} placeholder="Ej. Ley 213 código del trabajo" />
        </label>
        <button className="btn-primary" type="submit" disabled={busy}>
          {busy ? "Redactando…" : "Generar borrador"}
        </button>
        <ErrorLine>{error}</ErrorLine>
        {warning ? <Notice>{warning}</Notice> : null}
        <label className="lbl">
          Texto editable
          <textarea className="area" style={{ minHeight: "16rem" }} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <div className="row">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => body.trim() && addDraft({ titulo: caratula || tipo, tipo, cuerpo: body })}
          >
            Guardar en este navegador
          </button>
          <button type="button" className="btn-ghost" onClick={() => body.trim() && downloadText("borrador-lexia.txt", body)}>
            Descargar .txt
          </button>
        </div>
      </form>
      {drafts.map((item) => (
        <article key={item.id} className="panel">
          <b>{item.titulo}</b>
          <p className="note">{item.tipo}</p>
          <button type="button" className="btn-ghost" onClick={() => removeDraft(item.id)}>
            Quitar
          </button>
        </article>
      ))}
    </div>
  );
}

export function DocumentsView() {
  const cases = useStudio((s) => s.cases);
  const documents = useStudio((s) => s.documents);
  const addDocument = useStudio((s) => s.addDocument);
  const removeDocument = useStudio((s) => s.removeDocument);
  const addTrace = useStudio((s) => s.addTrace);
  const [title, setTitle] = useState("");
  const [texto, setTexto] = useState("");
  const [tema, setTema] = useState("");
  const [caseId, setCaseId] = useState("");
  const [hash, setHash] = useState("");
  const [reading, setReading] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="stack">
      <Intro
        kicker="Documentos"
        title="Leer lo que está escrito."
        lede="El análisis enumera fechas, montos y obligaciones que aparecen en el texto. El envío llega al modelo: no pegue más datos de los necesarios."
      />
      <form
        className="panel stack"
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          setError(null);
          void analyzeDocument({ data: { texto, tema } })
            .then(async (result) => {
              const digest = await sha256Hex(texto);
              setHash(digest);
              if (!result.ok) {
                setError(result.error);
                addTrace({ kind: "análisis", query: title || tema || "documento", status: "error", detail: result.error });
                return;
              }
              setReading(result.text);
              addTrace({ kind: "análisis", query: title || "documento", status: "ok", detail: digest.slice(0, 16) });
            })
            .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Error"))
            .finally(() => setBusy(false));
        }}
      >
        <label className="lbl">
          Título
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="lbl">
          Tema jurídico para buscar en la BACN
          <input className="field" value={tema} onChange={(e) => setTema(e.target.value)} placeholder="Opcional. No ponga nombres de partes." />
        </label>
        <label className="lbl">
          Texto
          <textarea className="area" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </label>
        <button className="btn-primary" disabled={busy} type="submit">
          {busy ? "Leyendo…" : "Analizar"}
        </button>
        <ErrorLine>{error}</ErrorLine>
        {hash ? <p className="mono">SHA-256 {hash}</p> : null}
        {reading ? <p style={{ whiteSpace: "pre-wrap" }}>{reading}</p> : null}
        <div className="row">
          <label className="lbl">
            Vincular a causa
            <select className="select" value={caseId} onChange={(e) => setCaseId(e.target.value)}>
              <option value="">Sin causa</option>
              {cases.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.caratula}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              if (!texto.trim() || !title.trim() || !hash) return;
              addDocument({ title: title.trim(), body: texto, caseId: caseId || null, sha256: hash });
            }}
          >
            Guardar nota local
          </button>
        </div>
      </form>
      {documents.map((item) => (
        <article key={item.id} className="panel">
          <b>{item.title}</b>
          <p className="mono">{item.sha256}</p>
          <button type="button" className="btn-ghost" onClick={() => removeDocument(item.id)}>
            Quitar
          </button>
        </article>
      ))}
    </div>
  );
}

export function ClientsView() {
  const clients = useStudio((s) => s.clients);
  const addClient = useStudio((s) => s.addClient);
  const removeClient = useStudio((s) => s.removeClient);
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState("Persona física");
  const [contacto, setContacto] = useState("");
  const [notas, setNotas] = useState("");
  return (
    <div className="stack">
      <Intro kicker="Clientes" title="Fichas del estudio." lede="Quedan en este navegador. Evite cargar datos que no necesite para identificar la carpeta." />
      <form
        className="panel stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (nombre.trim().length < 2) return;
          addClient({ nombre: nombre.trim(), tipo, contacto: contacto.trim(), notas: notas.trim() });
          setNombre("");
          setContacto("");
          setNotas("");
        }}
      >
        <div className="row">
          <label className="lbl">
            Nombre o razón social
            <input className="field" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
          </label>
          <label className="lbl">
            Tipo
            <select className="select" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option>Persona física</option>
              <option>Persona jurídica</option>
            </select>
          </label>
          <label className="lbl">
            Contacto
            <input className="field" value={contacto} onChange={(e) => setContacto(e.target.value)} />
          </label>
        </div>
        <label className="lbl">
          Notas
          <textarea className="area" value={notas} onChange={(e) => setNotas(e.target.value)} />
        </label>
        <button className="btn-primary" type="submit">
          Guardar ficha
        </button>
      </form>
      {clients.map((item) => (
        <article key={item.id} className="panel">
          <b>{item.nombre}</b>
          <p className="note">
            {item.tipo} {item.contacto ? `· ${item.contacto}` : ""}
          </p>
          <p>{item.notas}</p>
          <button type="button" className="btn-ghost" onClick={() => removeClient(item.id)}>
            Quitar
          </button>
        </article>
      ))}
    </div>
  );
}

export function AgendaView() {
  const deadlines = useStudio((s) => s.deadlines);
  const cases = useStudio((s) => s.cases);
  const toggleDeadline = useStudio((s) => s.toggleDeadline);
  const removeDeadline = useStudio((s) => s.removeDeadline);
  const today = new Date().toISOString().slice(0, 10);
  const ordered = [...deadlines].sort((a, b) => a.due.localeCompare(b.due));
  return (
    <div className="stack">
      <Intro kicker="Agenda" title="Vencimientos guardados." lede="La lista sale de los plazos que usted confirmó. No consulta el calendario judicial por su cuenta." />
      {ordered.length === 0 ? <Notice>No hay vencimientos.</Notice> : null}
      {ordered.map((item) => {
        const cause = cases.find((file) => file.id === item.caseId);
        const late = !item.done && item.due < today;
        return (
          <article key={item.id} className="panel row">
            <div style={{ flex: 1 }}>
              <b>{item.title}</b>
              <p className="note">
                {formatLongDate(item.due)} · {item.mode} · {item.days} días {cause ? `· ${cause.caratula}` : ""} {late ? "· vencido" : ""}
              </p>
            </div>
            <button type="button" className="btn-ghost" onClick={() => toggleDeadline(item.id)}>
              {item.done ? "Reabrir" : "Marcar hecho"}
            </button>
            <button type="button" className="btn-ghost" onClick={() => removeDeadline(item.id)}>
              Quitar
            </button>
          </article>
        );
      })}
    </div>
  );
}

export function LaborView() {
  const [salary, setSalary] = useState(0);
  const [divisor, setDivisor] = useState(30);
  const [preaviso, setPreaviso] = useState(0);
  const [indemnizacion, setIndemnizacion] = useState(0);
  const [meses, setMeses] = useState(0);
  const daily = divisor > 0 ? salary / divisor : 0;
  const pre = daily * preaviso;
  const ind = daily * indemnizacion;
  const aguinaldo = (salary / 12) * meses;
  const total = pre + ind + aguinaldo;
  return (
    <div className="stack">
      <Intro
        kicker="Liquidación"
        title="Aritmética en guaraníes."
        lede="Los días de preaviso e indemnización no están fijados por esta pantalla. Usted los escribe después de leer el Código del Trabajo en la ficha oficial."
      />
      <div className="panel stack">
        <div className="row">
          <label className="lbl">
            Salario mensual (Gs.)
            <input className="field" type="number" min={0} value={salary} onChange={(e) => setSalary(Number(e.target.value))} />
          </label>
          <label className="lbl">
            Divisor del día
            <input className="field" type="number" min={1} value={divisor} onChange={(e) => setDivisor(Number(e.target.value))} />
          </label>
          <label className="lbl">
            Días de preaviso
            <input className="field" type="number" min={0} value={preaviso} onChange={(e) => setPreaviso(Number(e.target.value))} />
          </label>
          <label className="lbl">
            Días de indemnización
            <input className="field" type="number" min={0} value={indemnizacion} onChange={(e) => setIndemnizacion(Number(e.target.value))} />
          </label>
          <label className="lbl">
            Meses para aguinaldo proporcional
            <input className="field" type="number" min={0} max={12} value={meses} onChange={(e) => setMeses(Number(e.target.value))} />
          </label>
        </div>
        <Notice>
          Fórmulas usadas, y ninguna otra: día = salario / {divisor || "—"}; preaviso = día × {preaviso}; indemnización = día × {indemnizacion}; aguinaldo proporcional = salario / 12 × {meses}.
        </Notice>
        <table className="table">
          <tbody>
            <tr>
              <th>Preaviso</th>
              <td>{formatGuarani(pre)}</td>
            </tr>
            <tr>
              <th>Indemnización</th>
              <td>{formatGuarani(ind)}</td>
            </tr>
            <tr>
              <th>Aguinaldo proporcional</th>
              <td>{formatGuarani(aguinaldo)}</td>
            </tr>
            <tr>
              <th>Total de estas partidas</th>
              <td>{formatGuarani(total)}</td>
            </tr>
          </tbody>
        </table>
        <a href="https://www.bacn.gov.py/leyes-paraguayas/2608/ley-n-213-establece-el-codigo-del-trabajo-br" target="_blank" rel="noreferrer">
          Abrir la ficha de la Ley Nº 213 en la BACN
        </a>
      </div>
    </div>
  );
}

export function SignView() {
  const [text, setText] = useState("");
  const [hash, setHash] = useState("");
  return (
    <div className="stack">
      <Intro
        kicker="Integridad"
        title="Huella del archivo, no una firma."
        lede="El SHA-256 se calcula en el navegador. No es la firma electrónica cualificada prevista por la legislación paraguaya ni un sello de tiempo."
      />
      <div className="panel stack">
        <label className="lbl">
          Texto
          <textarea className="area" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <input
          className="field"
          type="file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            void file.text().then(setText);
          }}
        />
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            void sha256Hex(text).then(setHash);
          }}
        >
          Calcular SHA-256
        </button>
        {hash ? <p className="mono">{hash}</p> : null}
        <a href="https://www.bacn.gov.py/buscar/buscar?s=firma%20electronica" target="_blank" rel="noreferrer">
          Buscar «firma electrónica» en la BACN
        </a>
      </div>
    </div>
  );
}

export function StudioView() {
  const cases = useStudio((s) => s.cases);
  const deadlines = useStudio((s) => s.deadlines);
  const members = useStudio((s) => s.members);
  const clients = useStudio((s) => s.clients);
  const addMember = useStudio((s) => s.addMember);
  const removeMember = useStudio((s) => s.removeMember);
  const [name, setName] = useState("");
  const [role, setRole] = useState("Abogado");
  const today = new Date().toISOString().slice(0, 10);
  const soon = deadlines.filter((item) => !item.done && item.due >= today).slice(0, 5);
  return (
    <div className="stack">
      <Intro kicker="Estudio" title="Tablero del despacho." lede="Cifras de lo guardado en este navegador. No hay un servidor de equipo compartido." />
      <div className="cards-3">
        {[
          ["Causas", String(cases.length)],
          ["Clientes", String(clients.length)],
          ["Vencimientos abiertos", String(deadlines.filter((item) => !item.done).length)],
        ].map(([label, value]) => (
          <article key={label} className="panel">
            <div className="eyebrow">{label}</div>
            <h2>{value}</h2>
          </article>
        ))}
      </div>
      <div className="panel stack">
        <h2>Próximos vencimientos</h2>
        {soon.length === 0 ? <Notice>No hay vencimientos futuros.</Notice> : null}
        {soon.map((item) => (
          <p key={item.id}>
            {formatLongDate(item.due)} · {item.title}
          </p>
        ))}
      </div>
      <form
        className="panel row"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          addMember(name.trim(), role.trim() || "Abogado");
          setName("");
        }}
      >
        <label className="lbl">
          Integrante
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="lbl">
          Rol interno
          <input className="field" value={role} onChange={(e) => setRole(e.target.value)} />
        </label>
        <button className="btn-primary" type="submit">
          Sumar
        </button>
      </form>
      {members.map((item) => (
        <article key={item.id} className="panel row">
          <div>
            <b>{item.name}</b>
            <p className="note">{item.role}</p>
          </div>
          <button type="button" className="btn-ghost" onClick={() => removeMember(item.id)}>
            Quitar
          </button>
        </article>
      ))}
    </div>
  );
}

export function AutomationView() {
  const deadlines = useStudio((s) => s.deadlines);
  const alertDays = useStudio((s) => s.alertDays);
  const setAlertDays = useStudio((s) => s.setAlertDays);
  const today = new Date();
  const limit = new Date(today.getTime() + alertDays * 86400000).toISOString().slice(0, 10);
  const todayKey = today.toISOString().slice(0, 10);
  const due = deadlines.filter((item) => !item.done && item.due >= todayKey && item.due <= limit);
  return (
    <div className="stack">
      <Intro
        kicker="Avisos"
        title="Regla local de vencimientos."
        lede="No hay correo, SMS ni un proceso que corra de noche. El aviso aparece cuando abre esta pantalla."
      />
      <label className="lbl">
        Avisar con esta anticipación (días)
        <input className="field" type="number" min={1} max={60} value={alertDays} onChange={(e) => setAlertDays(Number(e.target.value) || 1)} />
      </label>
      {due.length === 0 ? <Notice>Nada vence dentro de esa ventana.</Notice> : null}
      {due.map((item) => (
        <article key={item.id} className="panel">
          <b>{item.title}</b>
          <p className="note">{formatLongDate(item.due)}</p>
        </article>
      ))}
    </div>
  );
}

export function SecurityView() {
  const traces = useStudio((s) => s.traces);
  const wipe = useStudio((s) => s.wipe);
  const cases = useStudio((s) => s.cases);
  const clients = useStudio((s) => s.clients);
  const drafts = useStudio((s) => s.drafts);
  const deadlines = useStudio((s) => s.deadlines);
  const documents = useStudio((s) => s.documents);
  const [portals, setPortals] = useState<PortalStatus[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const result = await listPortals();
    if (result.ok) setPortals(result.items);
  }

  useEffect(() => {
    void load().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "No se leyó el registro de fuentes."));
  }, []);

  return (
    <div className="stack">
      <Intro
        kicker="Fuentes y seguridad"
        title="Qué está verificado y qué no."
        lede="La base guarda el catálogo público de portales y la última comprobación. Las causas, clientes y consultas quedan solo en este navegador."
      />
      <div className="row">
        <button
          type="button"
          className="btn-primary"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError(null);
            void verifyPortals({ data: {} })
              .then(() => load())
              .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "No se pudo verificar."))
              .finally(() => setBusy(false));
          }}
        >
          {busy ? "Comprobando portales…" : "Verificar fuentes ahora"}
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={() =>
            downloadText(
              "lexia-estudio.json",
              JSON.stringify({ cases, clients, drafts, deadlines, documents }, null, 2),
            )
          }
        >
          Exportar datos locales
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            if (window.confirm("Esto borra causas, clientes, borradores y el historial de este navegador.")) wipe();
          }}
        >
          Borrar datos locales
        </button>
      </div>
      <ErrorLine>{error}</ErrorLine>
      {portals.map((portal) => (
        <article key={portal.id} className="panel stack">
          <div className="row">
            <h2 style={{ margin: 0 }}>{portal.name}</h2>
            <span className={portal.reachable ? "pill" : "module-state partial"} style={{ position: "static" }}>
              {portal.reachable === null ? "Sin comprobación" : portal.reachable ? `HTTP ${portal.httpStatus}` : "No verificable"}
            </span>
          </div>
          <p className="note">{portal.institution}</p>
          <p>{portal.role}</p>
          <p className="note">{portal.accessNote}</p>
          <p className="note">{portal.robotsPolicy}</p>
          {portal.note ? <p className="note">{portal.note}</p> : null}
          {portal.checkedAt ? <p className="note">Última comprobación: {new Date(portal.checkedAt).toLocaleString("es-PY")}</p> : null}
          <a href={portal.url} target="_blank" rel="noreferrer">
            {portal.url}
          </a>
        </article>
      ))}
      <div className="panel stack">
        <h2>Trazas de este navegador</h2>
        {traces.length === 0 ? <Notice>Todavía no hay consultas.</Notice> : null}
        {traces.slice(0, 30).map((item) => (
          <p key={item.id} className="note">
            {new Date(item.at).toLocaleString("es-PY")} · {item.kind} · {item.status} · {item.query} · {item.detail}
          </p>
        ))}
      </div>
    </div>
  );
}
