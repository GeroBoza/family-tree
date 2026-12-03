"use client";

import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export type DateFieldValue = {
  choice: "EXACT" | "APPROXIMATE" | "UNKNOWN";
  year?: number | null;
  month?: number | null;
  day?: number | null;
};

function toDateInputValue(value: DateFieldValue): string {
  if (value.year == null) return "";
  const month = value.month ?? 1;
  const day = value.day ?? 1;
  return `${String(value.year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function fromDateInputValue(
  raw: string,
  choice: DateFieldValue["choice"],
): DateFieldValue {
  if (!raw) {
    return { choice, year: null, month: null, day: null };
  }
  const [yearText, monthText, dayText] = raw.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (!year || !month || !day) {
    return { choice, year: null, month: null, day: null };
  }
  return { choice, year, month, day };
}

export function DateFields({
  label,
  value,
  onChange,
  requiredChoice = true,
}: {
  label: string;
  value: DateFieldValue;
  onChange: (v: DateFieldValue) => void;
  requiredChoice?: boolean;
}) {
  const inputId = `${label.replace(/\s+/g, "-").toLowerCase()}-date`;

  return (
    <fieldset className="space-y-2 rounded-2xl border border-[var(--color-border)] p-3">
      <legend className="px-1 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-3 text-sm">
        {(
          [
            ["EXACT", "Fecha exacta"],
            ["APPROXIMATE", "Fecha aproximada"],
            ["UNKNOWN", "No conozco la fecha"],
          ] as const
        ).map(([choice, text]) => (
          <label key={choice} className="flex items-center gap-2">
            <input
              type="radio"
              name={`${label}-choice`}
              checked={value.choice === choice}
              required={requiredChoice}
              onChange={() =>
                onChange({
                  choice,
                  year: choice === "UNKNOWN" ? null : value.year,
                  month: choice === "UNKNOWN" ? null : value.month,
                  day: choice === "UNKNOWN" ? null : value.day,
                })
              }
            />
            {text}
          </label>
        ))}
      </div>
      {value.choice !== "UNKNOWN" ? (
        <div className="space-y-1">
          <Label htmlFor={inputId}>Fecha</Label>
          <Input
            id={inputId}
            type="date"
            required={value.choice === "EXACT"}
            value={toDateInputValue(value)}
            onChange={(e) =>
              onChange(fromDateInputValue(e.target.value, value.choice))
            }
          />
        </div>
      ) : null}
    </fieldset>
  );
}

export function birthFromPerson(birth: {
  precision: string;
  certainty: string;
  year: number | null;
  month: number | null;
  day: number | null;
}): DateFieldValue {
  if (birth.precision === "UNKNOWN" || birth.certainty === "UNKNOWN") {
    return { choice: "UNKNOWN", year: null, month: null, day: null };
  }
  return {
    choice: birth.certainty === "APPROXIMATE" ? "APPROXIMATE" : "EXACT",
    year: birth.year,
    month: birth.month,
    day: birth.day,
  };
}
