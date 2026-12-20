import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { AgendaView, AutomationView, CasesView, ClientsView, DocumentsView, DraftView, LaborView, PlazosView, SecurityView, SignView, StudioView } from "@/components/practice-views";
import { AcademyView, JurisView, LibraryView, ResearchView } from "@/components/research-views";
import { ChatView } from "@/components/chat-view";
import { HomeView } from "@/components/home-view";
import { GROUPS, NAV, type ViewId } from "@/components/nav";

export function LexiaApp() {
  const [view, setView] = useState<ViewId>("home");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const current = NAV.find((item) => item.id === view) ?? NAV[0];

  useEffect(() => {
    const saved = localStorage.getItem("lexia-theme");
    if (saved === "dark" || saved === "light") setTheme(saved);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("lexia-theme", theme);
  }, [theme]);

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          <div className="logo">L</div>
          <div>
            <strong>LexIA</strong>
            <small>PARAGUAY · LEGAL</small>
          </div>
        </div>
        <nav className="nav-scroll" aria-label="Módulos">
          {GROUPS.map((group) => (
            <div key={group}>
              <div className="nav-title">{group}</div>
              {NAV.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={item.id === view ? "nav-item active" : "nav-item"}
                    aria-current={item.id === view ? "page" : undefined}
                    onClick={() => {
                      setView(item.id);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    <Icon size={18} strokeWidth={1.75} />
                    {item.label}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="side-footer">
          <b>Fuente o silencio</b>
          <p>Si el portal no responde, LexIA lo dice. No completa la norma.</p>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="bread">
            LEXIA / <strong>{current.crumb}</strong>
          </div>
          <div className="top-actions">
            <span className="badge">Asunción · fuentes oficiales</span>
            <button
              type="button"
              className="theme-toggle"
              aria-pressed={theme === "dark"}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />} {theme === "dark" ? "Modo claro" : "Modo oscuro"}
            </button>
            <div className="avatar" aria-hidden>
              L
            </div>
          </div>
        </header>
        <div className="content">
          {view === "home" ? <HomeView onOpen={setView} /> : null}
          {view === "chat" ? <ChatView /> : null}
          {view === "investigacion" ? <ResearchView /> : null}
          {view === "biblioteca" ? <LibraryView /> : null}
          {view === "jurisprudencia" ? <JurisView /> : null}
          {view === "academia" ? <AcademyView /> : null}
          {view === "plazos" ? <PlazosView /> : null}
          {view === "expedientes" ? <CasesView /> : null}
          {view === "escritos" ? <DraftView /> : null}
          {view === "documentos" ? <DocumentsView /> : null}
          {view === "clientes" ? <ClientsView /> : null}
          {view === "agenda" ? <AgendaView /> : null}
          {view === "laboral" ? <LaborView /> : null}
          {view === "firma" ? <SignView /> : null}
          {view === "estudio" ? <StudioView /> : null}
          {view === "automatizacion" ? <AutomationView /> : null}
          {view === "seguridad" ? <SecurityView /> : null}
        </div>
      </div>
    </div>
  );
}
