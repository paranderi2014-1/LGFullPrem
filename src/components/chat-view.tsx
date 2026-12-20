import { useState } from "react";
import { askLexia } from "@/lib/legal.functions";
import { useStudio, type ChatMessage } from "@/lib/studio";
import { ErrorLine, Intro } from "@/components/chrome";

const SUGGESTIONS = [
  "¿Dónde consulto el Código Procesal Civil en la BACN?",
  "Necesito la ficha de la Ley 213 del trabajo, sin completar artículos de memoria.",
  "¿Qué portal oficial publica la jurisprudencia de la Corte Suprema?",
  "Organizá los pasos para revisar un plazo, sin citar artículos que no estén en la fuente.",
];

export function ChatView() {
  const messages = useStudio((s) => s.messages);
  const setMessages = useStudio((s) => s.setMessages);
  const addTrace = useStudio((s) => s.addTrace);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(content: string) {
    const query = content.trim();
    if (!query || busy) return;
    const history: ChatMessage[] = [
      ...messages,
      { id: crypto.randomUUID(), role: "user", content: query },
    ];
    setMessages(history);
    setText("");
    setBusy(true);
    setError(null);
    try {
      const result = await askLexia({
        data: { messages: history.map(({ role, content: body }) => ({ role, content: body })) },
      });
      if (!result.ok) {
        setError(result.error);
        addTrace({ kind: "chat", query, status: "error", detail: result.error });
        return;
      }
      setMessages([
        ...history,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: result.text,
          sources: result.sources,
          warning: result.warning,
        },
      ]);
      addTrace({
        kind: "chat",
        query,
        status: result.sources.length ? "ok" : "aviso",
        detail: result.warning,
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "No se pudo consultar.";
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Intro
        kicker="Asistente"
        title="Conversá con LexIA."
        lede="Cada consulta busca fichas públicas de la BACN antes de responder. No es asesoramiento ni un dictamen."
      />
      <div className="chat-layout">
        <div className="chat-main">
          <div className="chat-top">
            <div>
              <b>LexIA · lectura de fuentes</b>
              <div className="note">Modelo con extractos de la BACN. Sin fuente, no hay cita.</div>
            </div>
            <button type="button" className="btn-ghost" onClick={() => setMessages([])}>
              Nueva conversación
            </button>
          </div>
          <div className="conversation" aria-live="polite">
            {messages.length === 0 ? (
              <div>
                <h2>¿Qué norma hay que abrir?</h2>
                <p className="note">Elija una sugerencia o escriba la consulta. El envío consulta la BACN y, si responde, el modelo.</p>
                <div className="suggestions" style={{ marginTop: "1rem" }}>
                  {SUGGESTIONS.map((item) => (
                    <button key={item} type="button" className="suggestion" onClick={() => void send(item)}>
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <div key={message.id} className={message.role === "user" ? "message user" : "message bot"}>
                  {message.content}
                  {message.sources?.length ? (
                    <div style={{ marginTop: "0.7rem" }}>
                      {message.sources.map((source) => (
                        <a key={source.url} className="hit" href={source.url} target="_blank" rel="noreferrer">
                          <span className="pill">BACN</span> {source.title}
                        </a>
                      ))}
                    </div>
                  ) : null}
                  {message.warning ? <p className="disclaimer">{message.warning}</p> : null}
                </div>
              ))
            )}
            {busy ? <p className="note">Consultando la BACN y redactando solo con lo que se abrió…</p> : null}
          </div>
          <form
            className="composer-area"
            onSubmit={(event) => {
              event.preventDefault();
              void send(text);
            }}
          >
            <div className="composer">
              <textarea
                aria-label="Mensaje para LexIA"
                placeholder="Escribí la consulta…"
                rows={2}
                maxLength={1500}
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void send(text);
                  }
                }}
              />
              <button className="send" type="submit" aria-label="Enviar" disabled={busy}>
                ↑
              </button>
            </div>
            <ErrorLine>{error}</ErrorLine>
            <p className="disclaimer">
              El texto de la consulta se envía al modelo junto con el extracto oficial. No incluya datos de clientes si no hace falta.
            </p>
          </form>
        </div>
        <aside className="chat-aside">
          <h3>Cómo responde</h3>
          <p className="note">Primero el buscador público de la BACN. Después, como máximo, dos fichas. El modelo no puede citar otra cosa.</p>
          <div className="panel" style={{ marginTop: "1rem" }}>
            <b>Jurisprudencia</b>
            <p className="note">Los fallos no se copian. El portal de la Corte se abre en Jurisprudencia.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
