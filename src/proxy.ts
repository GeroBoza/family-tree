import { NextResponse } from "next/server";

/**
 * La sesión vive en el dominio del API (cookies cross-origin).
 * El proxy de Next ya no puede confiar en cookies del host de Netlify.
 * La protección de rutas la hace AuthGate en el layout de la app.
 */
export function proxy() {
  return NextResponse.next();
}

export const config = {
  matcher: [],
};
