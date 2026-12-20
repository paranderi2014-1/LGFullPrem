export type CountMode = "corridos" | "habiles";

export type DeadlineResult = {
  due: string;
  counted: string[];
  skipped: string[];
  warning: string | null;
};

function parseISODate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function fmt(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, amount: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + amount);
  return next;
}

function isWeekend(date: Date): boolean {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
}

export function formatLongDate(value: string): string {
  const date = parseISODate(value);
  if (!date) return value;
  return new Intl.DateTimeFormat("es-PY", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(date);
}

export function computeDeadline(input: {
  start: string;
  days: number;
  mode: CountMode;
  excludeStart: boolean;
  holidays: string[];
  rollToBusinessDay: boolean;
}): DeadlineResult | { error: string } {
  const start = parseISODate(input.start);
  if (!start) return { error: "La fecha inicial no es válida." };
  if (!Number.isInteger(input.days) || input.days < 1 || input.days > 3650) {
    return { error: "Indique un plazo entre 1 y 3650 días." };
  }
  const holidays = new Set(input.holidays.filter((item) => parseISODate(item)));
  const skipped: string[] = [];
  const counted: string[] = [];
  let cursor = input.excludeStart ? addDays(start, 1) : start;

  if (input.mode === "corridos") {
    const dueDate = addDays(cursor, input.days - 1);
    for (let index = 0; index < input.days; index += 1) {
      counted.push(fmt(addDays(cursor, index)));
    }
    let due = dueDate;
    let warning: string | null = null;
    if (input.rollToBusinessDay) {
      while (isWeekend(due) || holidays.has(fmt(due))) {
        skipped.push(fmt(due));
        due = addDays(due, 1);
      }
      warning =
        "Se corrió la fecha final al día siguiente que no es sábado, domingo ni feriado cargado por usted. Eso es un parámetro de la herramienta, no una regla legal citada.";
    } else if (isWeekend(due) || holidays.has(fmt(due))) {
      warning =
        "La fecha final cae en sábado, domingo o en un feriado que usted cargó. La herramienta no la mueve sola.";
    }
    return { due: fmt(due), counted, skipped, warning };
  }

  let guard = 0;
  while (counted.length < input.days) {
    guard += 1;
    if (guard > 8000) return { error: "No se pudo completar el cómputo." };
    const key = fmt(cursor);
    if (isWeekend(cursor) || holidays.has(key)) skipped.push(key);
    else counted.push(key);
    if (counted.length < input.days) cursor = addDays(cursor, 1);
  }
  return {
    due: counted[counted.length - 1] ?? fmt(cursor),
    counted,
    skipped,
    warning: null,
  };
}

export function formatGuarani(value: number): string {
  return new Intl.NumberFormat("es-PY", {
    style: "currency",
    currency: "PYG",
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function daysInclusive(start: string, end: string): number | null {
  const a = parseISODate(start);
  const b = parseISODate(end);
  if (!a || !b || b < a) return null;
  return Math.round((b.getTime() - a.getTime()) / 86400000) + 1;
}
