export type CountMode = "corridos" | "habiles";

export type PlazoInput = {
  startDate: string;
  days: number;
  mode: CountMode;
  excludeStart?: boolean;
  holidays?: string[];
};

export type PlazoResult = {
  dueDate: string;
  dueDateFormatted: string;
  notes: string[];
  disclaimer: string;
};

export const PARAGUAY_HOLIDAYS_2025_2026: string[] = [
  "2025-01-01", "2025-03-01", "2025-04-17", "2025-04-18", "2025-05-01",
  "2025-05-14", "2025-05-15", "2025-06-12", "2025-08-15", "2025-09-29",
  "2025-12-08", "2025-12-25",
  "2026-01-01", "2026-03-01", "2026-04-02", "2026-04-03", "2026-05-01",
  "2026-05-14", "2026-05-15", "2026-06-12", "2026-08-15", "2026-09-29",
  "2026-12-08", "2026-12-25",
];

function parseDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatEs(d: Date): string {
  return d.toLocaleDateString("es-PY", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function isWeekend(d: Date) {
  const n = d.getDay();
  return n === 0 || n === 6;
}

function isHoliday(d: Date, set: Set<string>) {
  return set.has(formatISO(d));
}

function isBusiness(d: Date, set: Set<string>) {
  return !isWeekend(d) && !isHoliday(d, set);
}

function nextBusiness(d: Date, set: Set<string>) {
  const n = new Date(d);
  n.setDate(n.getDate() + 1);
  while (!isBusiness(n, set)) n.setDate(n.getDate() + 1);
  return n;
}

export function computeDeadline(input: PlazoInput): PlazoResult {
  const { startDate, days, mode, excludeStart = true, holidays = [] } = input;
  if (!Number.isInteger(days) || days < 1) {
    throw new Error("La cantidad de días debe ser un entero positivo.");
  }
  const set = new Set([...PARAGUAY_HOLIDAYS_2025_2026, ...holidays]);
  let current = parseDate(startDate);
  if (Number.isNaN(current.getTime())) {
    throw new Error("Fecha de inicio inválida (YYYY-MM-DD).");
  }
  const notes: string[] = [];

  if (excludeStart) {
    current.setDate(current.getDate() + 1);
    notes.push("Se excluyó el día de inicio (el plazo corre desde el día siguiente).");
  }

  if (mode === "corridos") {
    current.setDate(current.getDate() + (days - 1));
    while (!isBusiness(current, set)) {
      current = nextBusiness(current, set);
      notes.push("El vencimiento original caía en día inhábil; se trasladó al siguiente día hábil.");
    }
  } else {
    let counted = 0;
    while (counted < days) {
      if (isBusiness(current, set)) counted++;
      if (counted < days) current.setDate(current.getDate() + 1);
    }
    notes.push(`Se contaron ${days} días hábiles (excluyendo sábados, domingos y feriados).`);
  }

  return {
    dueDate: formatISO(current),
    dueDateFormatted: formatEs(current),
    notes,
    disclaimer:
      "Herramienta de apoyo. Verifique el texto legal vigente, feriados oficiales y jurisprudencia. LexIA no sustituye el criterio profesional.",
  };
}
