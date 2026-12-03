import type { PartialFamilyDate } from "./types";

const MONTH_NAMES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Formato visual en español según precisión y certeza. */
export function formatFamilyDate(date: PartialFamilyDate | null | undefined): string {
  if (!date || date.precision === "UNKNOWN" || date.certainty === "UNKNOWN") {
    return "Fecha desconocida";
  }

  const approx = date.certainty === "APPROXIMATE" ? "Aprox. " : "";

  if (date.precision === "DAY" && date.year && date.month && date.day) {
    return `${approx}${pad2(date.day)}/${pad2(date.month)}/${date.year}`;
  }

  if (date.precision === "MONTH" && date.year && date.month) {
    const month = MONTH_NAMES[date.month - 1] ?? String(date.month);
    const capitalized = month.charAt(0).toUpperCase() + month.slice(1);
    return `${approx}${capitalized} de ${date.year}`;
  }

  if (date.precision === "YEAR" && date.year) {
    return `${approx}${date.year}`;
  }

  return "Fecha desconocida";
}

export function formatDateRangeSummary(
  birth: PartialFamilyDate | null | undefined,
  death: PartialFamilyDate | null | undefined,
  vitalStatus: "LIVING" | "DECEASED" | "UNKNOWN",
): string | null {
  const birthLabel =
    birth && birth.precision !== "UNKNOWN"
      ? formatFamilyDate(birth)
      : null;
  const deathLabel =
    vitalStatus === "DECEASED" && death && death.precision !== "UNKNOWN"
      ? formatFamilyDate(death)
      : vitalStatus === "DECEASED"
        ? "?"
        : null;

  if (!birthLabel && !deathLabel) return null;
  if (vitalStatus === "DECEASED") {
    return `${birthLabel ?? "?"} – ${deathLabel ?? "?"}`;
  }
  return birthLabel;
}
