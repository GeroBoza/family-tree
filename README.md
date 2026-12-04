# Orígenes

Aplicación web para crear y compartir árboles genealógicos familiares.

Arquitectura:

- **Frontend**: Next.js 16 (App Router) en **Netlify**
- **Backend**: Express + Prisma + Better Auth + S3 en **Donweb** (VPS), hablando MySQL por `localhost`
- El navegador llama al API con `NEXT_PUBLIC_API_URL` (CORS + cookies cross-origin)

```text
Browser → Netlify (Next)     UI
Browser → Donweb (Express)   /api/*  → MySQL localhost + S3
```

## Requisitos previos

1. Node.js 22+
2. Base MySQL vacía llamada exactamente `family-tree`:

```sql
CREATE DATABASE `family-tree` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

La aplicación **no** crea la base de datos.

## Instalación local (dos procesos)

```bash
# Frontend
npm install
cp .env.example .env.local
# NEXT_PUBLIC_API_URL=http://localhost:4000

# Backend
cd backend
npm install
cp .env.example .env
# Completar DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL=http://localhost:4000,
# CORS_ORIGIN=http://localhost:3000, FRONTEND_URL=http://localhost:3000, S3_*, SMTP_*
npm run db:generate
npm run db:migrate:deploy
# opcional:
npm run db:seed
```

Terminal 1 — API:

```bash
cd backend && npm run dev
```

Terminal 2 — UI:

```bash
npm run dev
# o: npm run dev:web
```

Desde la raíz también: `npm run dev:api` (API) + `npm run dev` (Next).

Usuario demo del seed: `demo@origenes.local` / `Demo1234!`

## Scripts de base de datos (solo `backend/`)

| Script | Uso |
| --- | --- |
| `npm run db:generate` | `prisma generate` |
| `npm run db:migrate:dev -- --name nombre` | Desarrollo: crea y aplica migración |
| `npm run db:migrate:deploy` | Producción / primera instalación |
| `npm run db:migrate:status` | Estado de migraciones |
| `npm run db:seed` | Seed opcional (nunca automático en prod) |

**Reglas:** no usar `prisma db push` como flujo habitual; no modificar migraciones ya aplicadas; no ejecutar migraciones al iniciar la app, en el build de Netlify ni por request.

## Autenticación (cross-origin)

- Better Auth vive en el API (`BETTER_AUTH_URL` = URL pública del backend).
- El cliente usa `createAuthClient({ baseURL: NEXT_PUBLIC_API_URL })`.
- `fetch` / `apiFetch` van con `credentials: "include"`.
- Express CORS: `CORS_ORIGIN` (allowlist) + `credentials: true`.
- Better Auth: `trustedOrigins` = misma allowlist; cookies `SameSite=None; Secure` para el modelo cross-site.
- La sesión **no** está en el dominio de Netlify: el proxy de Next no protege rutas por cookie; `AuthGate` consulta `authClient.getSession()`.

## Roles

- `OWNER` (Propietario): administra árbol, miembros e invitaciones; edita; arrastra layout; puede eliminar el árbol.
- `ORGANIZER` (Organizador): edita personas/relaciones y arrastra la disposición compartida del árbol.
- `EDITOR` (Editor): crea/edita personas y relaciones (sin mover nodos).
- `VIEWER` (Lector): consulta.

## Invitaciones

Enlaces reutilizables (7 días). La URL pública usa `FRONTEND_URL` (Netlify / localhost:3000), no el host del API.

## Fotografías (S3)

Credenciales solo en el backend. Variables: `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION`, `S3_BUCKET`, `S3_PREFIX`.

Limpieza de cargas pendientes: `cleanupExpiredUploads()` en `backend/src/lib/services/uploads.ts` (cron externo).

## Despliegue

### Backend (Donweb)

1. Subir la carpeta `backend/`
2. Node 22: `npm install && npm run db:migrate:deploy && npm start` (o pm2)
3. `DATABASE_URL` apunta a `127.0.0.1:3306` — **no** abrir MySQL a internet
4. Exponer solo el puerto del API (ideal: nginx + HTTPS)
5. Variables: ver `backend/.env.example` (`BETTER_AUTH_URL`, `CORS_ORIGIN`, `FRONTEND_URL`, S3, SMTP)

Checklist HTTPS/nginx: termina SSL en nginx, `proxy_pass` al `PORT` de Node, headers `X-Forwarded-Proto` / `Host`.

### Frontend (Netlify)

- Build: `npm run build` (sin Prisma ni migraciones)
- Variable: `NEXT_PUBLIC_API_URL=https://tu-api...`
- No hace falta `DATABASE_URL` ni secretos de auth/S3 en Netlify

## Exportación

- JSON versionado (`formatVersion: 1`) vía API.
- PNG de la pizarra (viewport React Flow).

## Pruebas

```bash
npm test
npm run lint
npm run build
cd backend && npm run build
```

Dominio/unitarias siguen en el repo raíz. La persistencia MySQL corre con el backend.

## Decisiones y supuestos

1. Backend autocontenido en `backend/` para desplegar solo esa carpeta en Donweb.
2. Layout con ELK layered + nodos auxiliares `family` (solo visuales).
3. Posiciones **no** se persisten; viewport sí (localStorage).
4. Concurrencia: `SELECT … FOR UPDATE` + `contentVersion`.
5. Parejas canónicas `personAId < personBId`.
6. Prisma 6 (URL clásica MySQL).

## Limitaciones reales

- Sin transferencia de OWNER.
- Sin email de invitaciones.
- PNG export depende de CORS/S3 para miniaturas privadas.
- nginx/SSL concreto en Donweb queda como checklist operativo (arriba).
