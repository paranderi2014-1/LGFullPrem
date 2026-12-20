import {
  Bell,
  Building2,
  CalendarClock,
  FileSearch,
  FolderOpen,
  GraduationCap,
  Home,
  Library,
  Lock,
  MessageSquare,
  PenLine,
  Scale,
  ShieldCheck,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export type ViewId =
  | "home"
  | "chat"
  | "plazos"
  | "expedientes"
  | "escritos"
  | "investigacion"
  | "biblioteca"
  | "jurisprudencia"
  | "clientes"
  | "agenda"
  | "documentos"
  | "laboral"
  | "firma"
  | "estudio"
  | "automatizacion"
  | "academia"
  | "seguridad";

export const NAV: { id: ViewId; label: string; crumb: string; group: string; icon: LucideIcon }[] = [
  { id: "home", label: "Inicio", crumb: "INICIO", group: "Trabajo", icon: Home },
  { id: "chat", label: "Chat con LexIA", crumb: "CHAT", group: "Trabajo", icon: MessageSquare },
  { id: "investigacion", label: "Investigación", crumb: "INVESTIGACIÓN", group: "Trabajo", icon: FileSearch },
  { id: "escritos", label: "Redacción", crumb: "REDACCIÓN", group: "Trabajo", icon: PenLine },
  { id: "expedientes", label: "Expedientes", crumb: "EXPEDIENTES", group: "Trabajo", icon: FolderOpen },
  { id: "plazos", label: "Plazos", crumb: "PLAZOS", group: "Trabajo", icon: CalendarClock },
  { id: "biblioteca", label: "Biblioteca", crumb: "BIBLIOTECA", group: "Estudio", icon: Library },
  { id: "jurisprudencia", label: "Jurisprudencia", crumb: "JURISPRUDENCIA", group: "Estudio", icon: Scale },
  { id: "clientes", label: "Clientes", crumb: "CLIENTES", group: "Estudio", icon: Users },
  { id: "agenda", label: "Agenda", crumb: "AGENDA", group: "Estudio", icon: Bell },
  { id: "documentos", label: "Documentos", crumb: "DOCUMENTOS", group: "Estudio", icon: FileSearch },
  { id: "laboral", label: "Liquidación", crumb: "LIQUIDACIÓN", group: "Estudio", icon: Scale },
  { id: "academia", label: "Academia", crumb: "ACADEMIA", group: "Estudio", icon: GraduationCap },
  { id: "firma", label: "Integridad", crumb: "INTEGRIDAD", group: "Sistema", icon: Lock },
  { id: "automatizacion", label: "Avisos", crumb: "AVISOS", group: "Sistema", icon: Workflow },
  { id: "estudio", label: "Estudio", crumb: "ESTUDIO", group: "Sistema", icon: Building2 },
  { id: "seguridad", label: "Fuentes", crumb: "FUENTES", group: "Sistema", icon: ShieldCheck },
];

export const GROUPS = ["Trabajo", "Estudio", "Sistema"];
