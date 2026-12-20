import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Actuacion = { id: string; fecha: string; texto: string };

export type CaseFile = {
  id: string;
  caratula: string;
  materia: string;
  juzgado: string;
  clienteId: string | null;
  memberId: string | null;
  estado: string;
  notas: string;
  actuaciones: Actuacion[];
  createdAt: string;
};

export type ClientRec = {
  id: string;
  nombre: string;
  tipo: string;
  contacto: string;
  notas: string;
};

export type DraftDoc = {
  id: string;
  titulo: string;
  tipo: string;
  cuerpo: string;
  createdAt: string;
};

export type Deadline = {
  id: string;
  title: string;
  start: string;
  days: number;
  mode: "corridos" | "habiles";
  due: string;
  caseId: string | null;
  done: boolean;
  createdAt: string;
};

export type DocNote = {
  id: string;
  title: string;
  body: string;
  caseId: string | null;
  sha256: string;
  createdAt: string;
};

export type Member = { id: string; name: string; role: string };

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: { title: string; url: string }[];
  warning?: string;
};

export type Trace = {
  id: string;
  at: string;
  kind: string;
  query: string;
  status: "ok" | "aviso" | "error";
  detail: string;
};

type StudioState = {
  cases: CaseFile[];
  clients: ClientRec[];
  drafts: DraftDoc[];
  deadlines: Deadline[];
  documents: DocNote[];
  members: Member[];
  messages: ChatMessage[];
  traces: Trace[];
  alertDays: number;
  addCase: (input: Omit<CaseFile, "id" | "createdAt" | "actuaciones">) => void;
  updateCase: (id: string, patch: Partial<CaseFile>) => void;
  removeCase: (id: string) => void;
  addActuacion: (caseId: string, fecha: string, texto: string) => void;
  addClient: (input: Omit<ClientRec, "id">) => void;
  removeClient: (id: string) => void;
  addDraft: (input: Omit<DraftDoc, "id" | "createdAt">) => string;
  removeDraft: (id: string) => void;
  addDeadline: (input: Omit<Deadline, "id" | "createdAt" | "done">) => void;
  toggleDeadline: (id: string) => void;
  removeDeadline: (id: string) => void;
  addDocument: (input: Omit<DocNote, "id" | "createdAt">) => void;
  removeDocument: (id: string) => void;
  addMember: (name: string, role: string) => void;
  removeMember: (id: string) => void;
  setMessages: (messages: ChatMessage[]) => void;
  addTrace: (input: Omit<Trace, "id" | "at">) => void;
  setAlertDays: (days: number) => void;
  wipe: () => void;
};

function uid(): string {
  return crypto.randomUUID();
}

const empty = {
  cases: [] as CaseFile[],
  clients: [] as ClientRec[],
  drafts: [] as DraftDoc[],
  deadlines: [] as Deadline[],
  documents: [] as DocNote[],
  members: [] as Member[],
  messages: [] as ChatMessage[],
  traces: [] as Trace[],
  alertDays: 3,
};

export const useStudio = create<StudioState>()(
  persist(
    (set) => ({
      ...empty,
      addCase: (input) =>
        set((state) => ({
          cases: [
            { ...input, id: uid(), createdAt: new Date().toISOString(), actuaciones: [] },
            ...state.cases,
          ],
        })),
      updateCase: (id, patch) =>
        set((state) => ({
          cases: state.cases.map((item) => (item.id === id ? { ...item, ...patch, id } : item)),
        })),
      removeCase: (id) => set((state) => ({ cases: state.cases.filter((item) => item.id !== id) })),
      addActuacion: (caseId, fecha, texto) =>
        set((state) => ({
          cases: state.cases.map((item) =>
            item.id === caseId
              ? { ...item, actuaciones: [...item.actuaciones, { id: uid(), fecha, texto }] }
              : item,
          ),
        })),
      addClient: (input) =>
        set((state) => ({ clients: [{ ...input, id: uid() }, ...state.clients] })),
      removeClient: (id) =>
        set((state) => ({ clients: state.clients.filter((item) => item.id !== id) })),
      addDraft: (input) => {
        const id = uid();
        set((state) => ({
          drafts: [{ ...input, id, createdAt: new Date().toISOString() }, ...state.drafts],
        }));
        return id;
      },
      removeDraft: (id) =>
        set((state) => ({ drafts: state.drafts.filter((item) => item.id !== id) })),
      addDeadline: (input) =>
        set((state) => ({
          deadlines: [
            { ...input, id: uid(), done: false, createdAt: new Date().toISOString() },
            ...state.deadlines,
          ],
        })),
      toggleDeadline: (id) =>
        set((state) => ({
          deadlines: state.deadlines.map((item) =>
            item.id === id ? { ...item, done: !item.done } : item,
          ),
        })),
      removeDeadline: (id) =>
        set((state) => ({ deadlines: state.deadlines.filter((item) => item.id !== id) })),
      addDocument: (input) =>
        set((state) => ({
          documents: [{ ...input, id: uid(), createdAt: new Date().toISOString() }, ...state.documents],
        })),
      removeDocument: (id) =>
        set((state) => ({ documents: state.documents.filter((item) => item.id !== id) })),
      addMember: (name, role) =>
        set((state) => ({ members: [...state.members, { id: uid(), name, role }] })),
      removeMember: (id) =>
        set((state) => ({ members: state.members.filter((item) => item.id !== id) })),
      setMessages: (messages) => set({ messages: messages.slice(-40) }),
      addTrace: (input) =>
        set((state) => ({
          traces: [{ ...input, id: uid(), at: new Date().toISOString() }, ...state.traces].slice(0, 120),
        })),
      setAlertDays: (days) => set({ alertDays: days }),
      wipe: () => set({ ...empty }),
    }),
    { name: "lexia-studio" },
  ),
);

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function downloadText(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
