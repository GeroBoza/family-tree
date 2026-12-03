export type DatePrecision = "DAY" | "MONTH" | "YEAR" | "UNKNOWN";
export type DateCertainty = "EXACT" | "APPROXIMATE" | "UNKNOWN";

export type PartialFamilyDate = {
  precision: DatePrecision;
  certainty: DateCertainty;
  year: number | null;
  month: number | null;
  day: number | null;
};

export type DateChoice = "EXACT" | "APPROXIMATE" | "UNKNOWN";
