import type { DateCertainty, DatePrecision, Person, VitalStatus } from "@prisma/client";
import {
  assertDeathNotBeforeBirth,
  buildFamilyDate,
  DateValidationError,
  emptyUnknownDate,
} from "./validate";
import type { DateChoice, PartialFamilyDate } from "./types";

export function personBirthDate(person: Pick<
  Person,
  | "birthPrecision"
  | "birthCertainty"
  | "birthYear"
  | "birthMonth"
  | "birthDay"
>): PartialFamilyDate {
  return {
    precision: person.birthPrecision,
    certainty: person.birthCertainty,
    year: person.birthYear,
    month: person.birthMonth,
    day: person.birthDay,
  };
}

export function personDeathDate(person: Pick<
  Person,
  | "deathPrecision"
  | "deathCertainty"
  | "deathYear"
  | "deathMonth"
  | "deathDay"
  | "vitalStatus"
>): PartialFamilyDate | null {
  if (person.vitalStatus !== "DECEASED") return null;
  if (!person.deathPrecision) return emptyUnknownDate();
  return {
    precision: person.deathPrecision,
    certainty: person.deathCertainty ?? "UNKNOWN",
    year: person.deathYear,
    month: person.deathMonth,
    day: person.deathDay,
  };
}

export type PersonDateInput = {
  choice: DateChoice;
  year?: number | null;
  month?: number | null;
  day?: number | null;
};

export function resolvePersonDates(input: {
  vitalStatus: VitalStatus;
  birth: PersonDateInput;
  death?: PersonDateInput | null;
}): {
  birthPrecision: DatePrecision;
  birthCertainty: DateCertainty;
  birthYear: number | null;
  birthMonth: number | null;
  birthDay: number | null;
  deathPrecision: DatePrecision | null;
  deathCertainty: DateCertainty | null;
  deathYear: number | null;
  deathMonth: number | null;
  deathDay: number | null;
} {
  const birth = buildFamilyDate(input.birth);

  let death = emptyUnknownDate();
  if (input.vitalStatus === "DECEASED") {
    if (!input.death) {
      throw new DateValidationError("Indicá la información de fallecimiento.");
    }
    death = buildFamilyDate(input.death);
    assertDeathNotBeforeBirth(birth, death);
  }

  return {
    birthPrecision: birth.precision,
    birthCertainty: birth.certainty,
    birthYear: birth.year,
    birthMonth: birth.month,
    birthDay: birth.day,
    deathPrecision: input.vitalStatus === "DECEASED" ? death.precision : null,
    deathCertainty: input.vitalStatus === "DECEASED" ? death.certainty : null,
    deathYear: input.vitalStatus === "DECEASED" ? death.year : null,
    deathMonth: input.vitalStatus === "DECEASED" ? death.month : null,
    deathDay: input.vitalStatus === "DECEASED" ? death.day : null,
  };
}
