import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthRequiredError } from "@/lib/auth/session";
import { ForbiddenError, NotFoundError } from "@/lib/auth/permissions";
import { RateLimitError } from "@/lib/auth/rate-limit";
import { FamilyRuleError } from "@/lib/domain/family/types";
import { DateValidationError } from "@/lib/domain/dates/validate";

export { ForbiddenError, NotFoundError };

export class ConflictError extends Error {
  readonly currentVersion?: number;

  constructor(message: string, currentVersion?: number) {
    super(message);
    this.name = "ConflictError";
    this.currentVersion = currentVersion;
  }
}

export class BadRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadRequestError";
  }
}

export function toErrorResponse(error: unknown): NextResponse {
  if (error instanceof AuthRequiredError) {
    return NextResponse.json({ error: error.message, code: "AUTH_REQUIRED" }, { status: 401 });
  }
  if (error instanceof ForbiddenError) {
    return NextResponse.json({ error: error.message, code: "FORBIDDEN" }, { status: 403 });
  }
  if (error instanceof NotFoundError) {
    return NextResponse.json({ error: error.message, code: "NOT_FOUND" }, { status: 404 });
  }
  if (error instanceof RateLimitError) {
    return NextResponse.json({ error: error.message, code: "RATE_LIMIT" }, { status: 429 });
  }
  if (error instanceof ConflictError) {
    return NextResponse.json(
      {
        error: error.message,
        code: "VERSION_CONFLICT",
        currentVersion: error.currentVersion,
      },
      { status: 409 },
    );
  }
  if (
    error instanceof FamilyRuleError ||
    error instanceof DateValidationError ||
    error instanceof BadRequestError
  ) {
    return NextResponse.json(
      {
        error: error.message,
        code: error instanceof FamilyRuleError ? error.code : "BAD_REQUEST",
      },
      { status: 400 },
    );
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Datos inválidos",
        code: "VALIDATION",
        details: error.flatten(),
      },
      { status: 400 },
    );
  }

  console.error("[api]", error);
  return NextResponse.json(
    { error: "Error interno del servidor", code: "INTERNAL" },
    { status: 500 },
  );
}
