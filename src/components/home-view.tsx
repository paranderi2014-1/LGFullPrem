import { ArrowUpRight, Scale } from "lucide-react";
import { useState } from "react";
import type { ViewId } from "@/components/nav";

const MODULES: {
  id: ViewId;
  nr: string;
  title: string;
  text: string;
  group: string;
  state: "Operativo" | "Parcial";
  image: "desk" | "library";
}[] = [
  {
    id: "chat",
    nr: "01",
    title: "LexIA AI",
    text: "Consulta con fichas reales de la BACN. Si la fuente no alcanza, la respuesta lo dice.",
    group: "IA y Conocimiento",
    state: "Operativo",
    image: "desk",
  },
  {
    id: "investigacion",
    nr: "02",
    title: "Investigación legal",
    text: "Buscador en vivo del portal Leyes Paraguayas, con enlace a la ficha oficial.",
    group: "IA y Conocimiento",
    state: "Operativo",
    image: "library",
  },
  {
    id: "biblioteca",
    nr: "03",
    title: "Biblioteca jurídica",
    text: "Apertura de fichas oficiales. La vigencia solo se afirma si la propia ficha la deja leer.",
    group: "IA y Conocimiento",
    state: "Operativo",
    image: "library",
  },
  {
    id: "jurisprudencia",
    nr: "04",
    title: "Jurisprudencia CSJ",
    text: "La búsqueda corre en el sistema oficial. Aquí no se copian fallos ni se inventan citas.",
    group: "IA y Conocimiento",
    state: "Parcial",
    image: "desk",
  },
  {
    id: "escritos",
    nr: "05",
    title: "Redactor",
    text: "Borrador armado solo con los hechos que usted escribe y la norma que se pudo abrir.",
    group: "Documentos y Redacción",
    state: "Operativo",
    image: "desk",
  },
  {
    id: "documentos",
    nr: "06",
    title: "Análisis documental",
    text: "Lectura del texto pegado, con huella SHA-256 y sin agregar hechos.",
    group: "Documentos y Redacción",
    state: "Operativo",
    image: "library",
  },
  {
    id: "firma",
    nr: "07",
    title: "Integridad",
    text: "Hash en el navegador. No es firma cualificada ni sustituye a un prestador habilitado.",
    group: "Documentos y Redacción",
    state: "Parcial",
    image: "desk",
  },
  {
    id: "expedientes",
    nr: "08",
    title: "Expedientes",
    text: "Carátula, actuaciones y estado. Los datos quedan en este navegador.",
    group: "Gestión Jurídica",
    state: "Operativo",
    image: "library",
  },
  {
    id: "clientes",
    nr: "09",
    title: "Clientes",
    text: "Fichas del estudio, vinculadas a causas, sin subirlas a una base compartida.",
    group: "Gestión Jurídica",
    state: "Operativo",
    image: "desk",
  },
  {
    id: "plazos",
    nr: "10",
    title: "Plazos",
    text: "Cómputo aritmético de días corridos o hábiles, con los feriados que usted cargue.",
    group: "Gestión Jurídica",
    state: "Operativo",
    image: "desk",
  },
  {
    id: "agenda",
    nr: "11",
    title: "Agenda",
    text: "Vencimientos guardados y avisos dentro de la aplicación.",
    group: "Gestión Jurídica",
    state: "Operativo",
    image: "library",
  },
  {
    id: "laboral",
    nr: "12",
    title: "Liquidación",
    text: "Aritmética en guaraníes. Los días de preaviso e indemnización los fija usted.",
    group: "Gestión Jurídica",
    state: "Operativo",
    image: "desk",
  },
  {
    id: "estudio",
    nr: "13",
    title: "Estudio",
    text: "Equipo, causas abiertas y vencimientos próximos en un solo tablero.",
    group: "Gestión Jurídica",
    state: "Operativo",
    image: "library",
  },
  {
    id: "automatizacion",
    nr: "14",
    title: "Avisos",
    text: "Regla local de vencimientos. No envía correos ni corre un servidor de notificaciones.",
    group: "Automatización",
    state: "Parcial",
    image: "desk",
  },
  {
    id: "academia",
    nr: "15",
    title: "Academia",
    text: "Lectura guiada de fichas oficiales, sin doctrina inventada.",
    group: "IA y Conocimiento",
    state: "Operativo",
    image: "library",
  },
  {
    id: "seguridad",
    nr: "16",
    title: "Fuentes y seguridad",
    text: "Estado de cada portal, trazas de este navegador y borrado local.",
    group: "Seguridad",
    state: "Operativo",
    image: "desk",
  },
];

const FILTERS = ["Todos", "IA y Conocimiento", "Documentos y Redacción", "Gestión Jurídica", "Automatización", "Seguridad"];

export function HomeView({ onOpen }: { onOpen: (view: ViewId) => void }) {
  const [filter, setFilter] = useState("Todos");
  const visible = MODULES.filter((item) => filter === "Todos" || item.group === filter);
  return (
    <div>
      <header className="intro">
        <div className="eyebrow">Estudio jurídico · República del Paraguay</div>
        <h1>
          La excelencia jurídica,
          <br />
          con fuente a la vista.
        </h1>
        <p>
          Consulte legislación en la Biblioteca del Congreso, prepare escritos con los hechos que usted aporta y
          lleve plazos, causas y clientes en este dispositivo.
        </p>
      </header>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">Fuentes oficiales</div>
          <h2>
            Su criterio.
            <br />
            Contraste en la ficha.
          </h2>
          <p>
            LexIA no inventa artículos ni fallos. Cada búsqueda normativa abre el texto publicado por la BACN o declara
            que no pudo verificarlo.
          </p>
          <button type="button" className="btn-primary" onClick={() => onOpen("chat")}>
            Iniciar consulta <ArrowUpRight size={16} />
          </button>
        </div>
        <img src="/media/desk.jpg" alt="Escritorio vacío con balanza de bronce y carpeta" />
      </section>
      <div className="cards-3">
        {[
          ["Investigar", "Busque en Leyes Paraguayas y abra la ficha.", "investigacion"],
          ["Redactar", "Un borrador que no agrega hechos ni citas.", "escritos"],
          ["Computar", "Días corridos o hábiles, con su calendario.", "plazos"],
        ].map(([title, text, view]) => (
          <button key={view} type="button" className="card" onClick={() => onOpen(view as ViewId)}>
            <div className="card-photo">
              <img src={view === "plazos" ? "/media/desk.jpg" : "/media/library.jpg"} alt="" />
            </div>
            <div className="card-body">
              <h3>
                {title} <ArrowUpRight size={16} />
              </h3>
              <p>{text}</p>
            </div>
          </button>
        ))}
      </div>
      <div className="section-head">
        <div>
          <div className="eyebrow">Ecosistema</div>
          <h2>Módulos del estudio</h2>
        </div>
        <span>{visible.length} en esta vista</span>
      </div>
      <div className="filters" role="group" aria-label="Filtrar módulos">
        {FILTERS.map((item) => (
          <button key={item} type="button" className={item === filter ? "chip on" : "chip"} onClick={() => setFilter(item)}>
            {item}
          </button>
        ))}
      </div>
      <div className="cards-3">
        {visible.map((item) => (
          <button key={item.id} type="button" className="card" onClick={() => onOpen(item.id)}>
            <div className="card-photo">
              <img
                src={item.image === "desk" ? "/media/desk.jpg" : "/media/library.jpg"}
                alt=""
                style={{ objectPosition: item.nr.endsWith("2") || item.nr.endsWith("6") ? "left center" : "center" }}
              />
              <span className="nr">{item.nr}</span>
              <span className={item.state === "Parcial" ? "module-state partial" : "module-state"}>{item.state}</span>
            </div>
            <div className="card-body">
              <span className="eyebrow">{item.group}</span>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
              <span className="linkish">Abrir módulo</span>
            </div>
          </button>
        ))}
      </div>
      <section className="arch">
        <div className="eyebrow">Arquitectura</div>
        <h2>Tres motores, una sola regla: no citar lo que no se abrió.</h2>
        <div className="core">
          <div className="core-mark">
            <Scale size={18} />
          </div>
          <div>
            <strong>Núcleo LexIA</strong>
            <p>Consulta la BACN antes de responder, deja el fallo en el portal de la Corte y guarda la causa en el navegador.</p>
          </div>
        </div>
        <div className="cards-3">
          {[
            ["Motor jurídico", "Fichas de www.bacn.gov.py, con fecha de promulgación cuando la página la imprime.", "investigacion"],
            ["Motor documental", "Lectura del texto que usted pega. Sin expedientes ajenos ni datos inventados.", "documentos"],
            ["Motor de gestión", "Causas, clientes, plazos y guaraníes. Privados de este dispositivo.", "estudio"],
          ].map(([title, text, view]) => (
            <button key={title} type="button" className="card" onClick={() => onOpen(view as ViewId)} style={{ background: "transparent", color: "inherit", boxShadow: "none" }}>
              <div className="card-body">
                <span className="eyebrow">{title}</span>
                <p style={{ color: "#d0d6dc" }}>{text}</p>
              </div>
            </button>
          ))}
        </div>
      </section>
      <section className="cta">
        <div className="cta-copy">
          <div className="eyebrow">Asunción</div>
          <h2>Abra una consulta con la ficha al lado.</h2>
          <p>El chat busca en la BACN, muestra los enlaces y se calla cuando la fuente no responde.</p>
          <button type="button" className="btn-primary" onClick={() => onOpen("investigacion")}>
            Buscar una norma
          </button>
        </div>
        <div className="cta-visual">
          <img src="/media/library.jpg" alt="Estantería de volúmenes jurídicos, sin personas" />
        </div>
      </section>
    </div>
  );
}
