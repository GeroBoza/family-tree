import type { DateChoice, PartialFamilyDate } from "./types";

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function isValidCalendarDay(
  year: number,
  month: number,
  day: number,
): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  let max = DAYS_IN_MONTH[month - 1]!;
  if (month === 2 && !isLeapYear(year)) max = 28;
  return day <= max;
}

export class DateValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DateValidationError";
  }
}

/** Construye una fecha familiar a partir de la elección del usuario. */
export function buildFamilyDate(input: {
  choice: DateChoice;
  year?: number | null;
  month?: number | null;
  day?: number | null;
}): PartialFamilyDate {
  if (input.choice === "UNKNOWN") {
    return {
      precision: "UNKNOWN",
      certainty: "UNKNOWN",
      year: null,
      month: null,
      day: null,
    };
  }

  const year = input.year ?? null;
  const month = input.month ?? null;
  const day = input.day ?? null;

  if (year == null || year < 1 || year > 9999) {
    throw new DateValidationError("Indicá un año válido.");
  }

  let precision: PartialFamilyDate["precision"];
  if (day != null) {
    if (month == null) {
      throw new DateValidationError("Si indicás el día, también el mes.");
    }
    if (!isValidCalendarDay(year, month, day)) {
      throw new DateValidationError("La fecha no es un día de calendario válido.");
    }
    precision = "DAY";
  } else if (month != null) {
    if (month < 1 || month > 12) {
      throw new DateValidationError("El mes debe estar entre 1 y 12.");
    }
    precision = "MONTH";
  } else {
    precision = "YEAR";
  }

  return {
    precision,
    certainty: input.choice === "APPROXIMATE" ? "APPROXIMATE" : "EXACT",
    year,
    month: precision === "YEAR" ? null : month,
    day: precision === "DAY" ? day : null,
  };
}

export function emptyUnknownDate(): PartialFamilyDate {
  return {
    precision: "UNKNOWN",
    certainty: "UNKNOWN",
    year: null,
    month: null,
    day: null,
  };
}

/**
 * Compara dos fechas parciales solo cuando la información permite concluir un orden.
 * Devuelve -1 si a < b, 1 si a > b, 0 si iguales en lo comparable, null si es ambiguo.
 */
export function comparePartialDates(
  a: PartialFamilyDate,
  b: PartialFamilyDate,
): -1 | 0 | 1 | null {
  if (
    a.precision === "UNKNOWN" ||
    b.precision === "UNKNOWN" ||
    a.year == null ||
    b.year == null
  ) {
    return null;
  }

  // Con certeza aproximada no forzar orden estricto entre rangos cercanos
  const bothApproximate =
    a.certainty === "APPROXIMATE" || b.certainty === "APPROXIMATE";

  if (a.year !== b.year) {
    if (bothApproximate && Math.abs(a.year - b.year) <= 1) return null;
    return a.year < b.year ? -1 : 1;
  }

  const aMonth = a.precision === "YEAR" ? null : a.month;
  const bMonth = b.precision === "YEAR" ? null : b.month;
  if (aMonth == null || bMonth == null) return null;
  if (aMonth !== bMonth) {
    return aMonth < bMonth ? -1 : 1;
  }

  const aDay = a.precision === "DAY" ? a.day : null;
  const bDay = b.precision === "DAY" ? b.day : null;
  if (aDay == null || bDay == null) return null;
  if (aDay === bDay) return 0;
  return aDay < bDay ? -1 : 1;
}

export function assertDeathNotBeforeBirth(
  birth: PartialFamilyDate,
  death: PartialFamilyDate,
): void {
  const cmp = comparePartialDates(death, birth);
  if (cmp === -1) {
    throw new DateValidationError(
      "La fecha de fallecimiento no puede ser anterior a la de nacimiento.",
    );
  }
}

/** Edad exacta solo si ambas fechas tienen precisión de día y certeza exacta. */
export function exactAgeYears(
  birth: PartialFamilyDate,
  reference: PartialFamilyDate = todayAsExactDate(),
): number | null {
  if (
    birth.precision !== "DAY" ||
    birth.certainty !== "EXACT" ||
    reference.precision !== "DAY" ||
    reference.certainty !== "EXACT" ||
    birth.year == null ||
    birth.month == null ||
    birth.day == null ||
    reference.year == null ||
    reference.month == null ||
    reference.day == null
  ) {
    return null;
  }

  let age = reference.year - birth.year;
  if (
    reference.month < birth.month ||
    (reference.month === birth.month && reference.day < birth.day)
  ) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

export function todayAsExactDate(now = new Date()): PartialFamilyDate {
  // Componentes de calendario local — fechas familiares no son instantes UTC
  return {
    precision: "DAY",
    certainty: "EXACT",
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}
