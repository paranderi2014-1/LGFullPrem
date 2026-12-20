/**
 * LexIA Paraguay — Motor de Plazos Procesales
 *
 * Reglas implementadas (práctica procesal paraguaya habitual):
 * - Días corridos vs. hábiles
 * - Exclusión del día de inicio (art. 150 y siguientes CPC — verificar texto vigente)
 * - Fin de semana → se traslada al siguiente día hábil
 * - Feriados nacionales configurables
 *
 * IMPORTANTE: Este motor es una herramienta de apoyo.
 * El profesional debe contrastar con el texto legal vigente y la jurisprudencia aplicable.
 */

export type CountMode = "corridos" | "habiles";

export type PlazoInput = {
  startDate: string; // YYYY-MM-DD
  days: number;
  mode: CountMode;
  excludeStart?: boolean; // por defecto true (día de notificación no cuenta)
  holidays?: string[]; // YYYY-MM-DD adicionales
};

export type PlazoResult = {
  dueDate: string; // YYYY-MM-DD
  dueDateFormatted: string;
  businessDaysCounted: number;
  calendarDaysElapsed: number;
  weekendAdjustments: number;
  holidayAdjustments: number;
  notes: string[];
  disclaimer: string;
};

/** Feriados nacionales de Paraguay (lista base; actualizar anualmente) */
export const PARAGUAY_HOLIDAYS_2025_2026: string[] = [
  // 2025
  "2025-01-01", // Año Nuevo
  "2025-03-01", // Día de los Héroes
  "2025-04-17", // Jueves Santo (aprox — verificar calendario oficial)
  "2025-04-18", // Viernes Santo
  "2025-05-01", // Día del Trabajador
  "2025-05-14", // Independencia Nacional
  "2025-05-15", // Independencia Nacional
  "2025-06-12", // Paz del Chaco
  "2025-08-15", // Fundación de Asunción
  "2025-09-29", // Victoria de Boquerón
  "2025-12-08", // Virgen de Caacupé
  "2025-12-25", // Navidad
  // 2026
  "2026-01-01",
  "2026-03-01",
  "2026-04-02", // Jueves Santo aprox
  "2026-04-03", // Viernes Santo
  "2026-05-01",
  "2026-05-14",
  "2026-05-15",
  "2026-06-12",
  "2026-08-15",
  "2026-09-29",
  "2026-12-08",
  "2026-12-25",
];

function parseDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatEs(d: Date): string {
  return d.toLocaleDateString("es-PY", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function isWeekend(d: Date): boolean {
  const day = d.getDay();
  return day === 0 || day === 6;
}

function isHoliday(d: Date, holidays: Set<string>): boolean {
  return holidays.has(formatISO(d));
}

function isBusinessDay(d: Date, holidays: Set<string>): boolean {
  return !isWeekend(d) && !isHoliday(d, holidays);
}

function nextBusinessDay(d: Date, holidays: Set<string>): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + 1);
  while (!isBusinessDay(next, holidays)) {
    next.setDate(next.getDate() + 1);
  }
  return next;
}

/**
 * Calcula la fecha de vencimiento de un plazo.
 */
export function computeDeadline(input: PlazoInput): PlazoResult {
  const {
    startDate,
    days,
    mode,
    excludeStart = true,
    holidays = [],
  } = input;

  if (days < 1 || !Number.isInteger(days)) {
    throw new Error("La cantidad de días debe ser un entero positivo.");
  }

  const holidaySet = new Set([
    ...PARAGUAY_HOLIDAYS_2025_2026,
    ...holidays,
  ]);

  let current = parseDate(startDate);
  if (Number.isNaN(current.getTime())) {
    throw new Error("Fecha de inicio inválida. Use formato YYYY-MM-DD.");
  }

  const notes: string[] = [];
  let weekendAdjustments = 0;
  let holidayAdjustments = 0;
  let businessDaysCounted = 0;
  let calendarDaysElapsed = 0;

  // Excluir el día de inicio (regla habitual: el plazo corre desde el día siguiente)
  if (excludeStart) {
    current.setDate(current.getDate() + 1);
    notes.push(
      "Se excluyó el día de inicio (el plazo comienza a correr al día siguiente)."
    );
  }

  if (mode === "corridos") {
    // Días corridos: se suman días de calendario y luego se ajusta el vencimiento si cae en inhábil
    current.setDate(current.getDate() + (days - 1));
    calendarDaysElapsed = days;

    // Si cae en fin de semana o feriado → siguiente hábil
    while (!isBusinessDay(current, holidaySet)) {
      if (isWeekend(current)) weekendAdjustments++;
      if (isHoliday(current, holidaySet)) holidayAdjustments++;
      current = nextBusinessDay(current, holidaySet);
      notes.push(
        "El vencimiento original caía en día inhábil; se trasladó al siguiente día hábil."
      );
    }
  } else {
    // Días hábiles: solo se cuentan días laborables
    let counted = 0;
    while (counted < days) {
      if (isBusinessDay(current, holidaySet)) {
        counted++;
        businessDaysCounted++;
      } else {
        if (isWeekend(current)) weekendAdjustments++;
        if (isHoliday(current, holidaySet)) holidayAdjustments++;
      }
      if (counted < days) {
        current.setDate(current.getDate() + 1);
        calendarDaysElapsed++;
      }
    }
    notes.push(`Se contaron ${days} días hábiles (excluyendo sábados, domingos y feriados).`);
  }

  const due = formatISO(current);

  return {
    dueDate: due,
    dueDateFormatted: formatEs(current),
    businessDaysCounted:
      mode === "habiles" ? businessDaysCounted : days - weekendAdjustments - holidayAdjustments,
    calendarDaysElapsed:
      mode === "corridos"
        ? calendarDaysElapsed
        : calendarDaysElapsed + 1,
    weekendAdjustments,
    holidayAdjustments,
    notes,
    disclaimer:
      "Herramienta de apoyo. Verifique siempre el texto legal vigente (CPC u otras normas aplicables), feriados oficiales del año y la jurisprudencia de la Corte Suprema. LexIA no sustituye el criterio profesional.",
  };
}
