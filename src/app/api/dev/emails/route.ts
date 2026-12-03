import { NextResponse } from "next/server";
import { getLocalEmailOutbox, clearLocalEmailOutbox } from "@/lib/email/send";

/** Solo desarrollo: inspeccionar el buzón SMTP local. */
export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "No disponible" }, { status: 404 });
  }
  return NextResponse.json({ emails: getLocalEmailOutbox() });
}

export async function DELETE() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "No disponible" }, { status: 404 });
  }
  clearLocalEmailOutbox();
  return NextResponse.json({ ok: true });
}
