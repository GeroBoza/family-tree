import { describe, expect, it } from "vitest";
import {
  assertDeathNotBeforeBirth,
  buildFamilyDate,
  comparePartialDates,
  exactAgeYears,
} from "@/lib/domain/dates/validate";
import { formatFamilyDate } from "@/lib/domain/dates/format";
import { DateValidationError } from "@/lib/domain/dates/validate";

describe("fechas parciales", () => {
  it("formatea según precisión y certeza", () => {
    expect(
      formatFamilyDate({
        precision: "DAY",
        certainty: "EXACT",
        year: 1940,
        month: 5,
        day: 12,
      }),
    ).toBe("12/05/1940");

    expect(
      formatFamilyDate({
        precision: "MONTH",
        certainty: "EXACT",
        year: 1940,
        month: 5,
        day: null,
      }),
    ).toBe("Mayo de 1940");

    expect(
      formatFamilyDate({
        precision: "YEAR",
        certainty: "APPROXIMATE",
        year: 1940,
        month: null,
        day: null,
      }),
    ).toBe("Aprox. 1940");

    expect(
      formatFamilyDate({
        precision: "UNKNOWN",
        certainty: "UNKNOWN",
        year: null,
        month: null,
        day: null,
      }),
    ).toBe("Fecha desconocida");
  });

  it("no inventa día 1 al conocer solo el año", () => {
    const d = buildFamilyDate({ choice: "EXACT", year: 1940 });
    expect(d).toEqual({
      precision: "YEAR",
      certainty: "EXACT",
      year: 1940,
      month: null,
      day: null,
    });
  });

  it("rechaza fallecimiento claramente anterior al nacimiento", () => {
    const birth = buildFamilyDate({
      choice: "EXACT",
      year: 1980,
      month: 5,
      day: 10,
    });
    const death = buildFamilyDate({
      choice: "EXACT",
      year: 1970,
      month: 1,
      day: 1,
    });
    expect(() => assertDeathNotBeforeBirth(birth, death)).toThrow(
      DateValidationError,
    );
  });

  it("no rechaza orden ambiguo con fechas aproximadas cercanas", () => {
    const a = buildFamilyDate({ choice: "APPROXIMATE", year: 1980 });
    const b = buildFamilyDate({ choice: "APPROXIMATE", year: 1981 });
    expect(comparePartialDates(a, b)).toBeNull();
  });

  it("no calcula edad exacta con fechas aproximadas", () => {
    const birth = buildFamilyDate({ choice: "APPROXIMATE", year: 1990 });
    expect(
      exactAgeYears(birth, {
        precision: "DAY",
        certainty: "EXACT",
        year: 2020,
        month: 1,
        day: 1,
      }),
    ).toBeNull();
  });
});
