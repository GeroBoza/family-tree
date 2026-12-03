import nodemailer from "nodemailer";
import { APP_NAME } from "@/lib/brand";

export type SendEmailInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

type LocalOutboxEntry = SendEmailInput & { at: string };

const globalEmail = globalThis as unknown as {
  localEmailOutbox?: LocalOutboxEntry[];
};

function smtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      process.env.SMTP_FROM,
  );
}

/**
 * Envío SMTP. Si faltan credenciales en desarrollo, guarda en un buzón local
 * en memoria (solo para pruebas). Nunca expone el contenido en respuestas HTTP.
 */
export async function sendEmail(input: SendEmailInput): Promise<{ mode: "smtp" | "local" }> {
  if (!smtpConfigured()) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP no configurado en producción.");
    }
    globalEmail.localEmailOutbox ??= [];
    globalEmail.localEmailOutbox.push({ ...input, at: new Date().toISOString() });
    console.info(
      `[email:local] Para=${input.to} Asunto=${input.subject} (revisá getLocalEmailOutbox)`,
    );
    return { mode: "local" };
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html ?? `<p>${input.text}</p>`,
  });

  return { mode: "smtp" };
}

export function getLocalEmailOutbox(): LocalOutboxEntry[] {
  return globalEmail.localEmailOutbox ?? [];
}

export function clearLocalEmailOutbox(): void {
  globalEmail.localEmailOutbox = [];
}

export async function sendPasswordResetEmail(to: string, url: string) {
  await sendEmail({
    to,
    subject: `Restablecer contraseña — ${APP_NAME}`,
    text: `Recibimos un pedido para restablecer tu contraseña en ${APP_NAME}.\n\nAbrí este enlace (vence pronto):\n${url}\n\nSi no pediste este cambio, ignorá este mensaje.`,
    html: `<p>Recibimos un pedido para restablecer tu contraseña en <strong>${APP_NAME}</strong>.</p><p><a href="${url}">Restablecer contraseña</a></p><p>Si no pediste este cambio, ignorá este mensaje.</p>`,
  });
}
