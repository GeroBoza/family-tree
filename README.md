# Orígenes

Aplicación web para crear y compartir árboles genealógicos familiares.

Stack: **Next.js 16 (App Router) + TypeScript**, **MySQL**, **Prisma**, **Better Auth**, **React Flow (`@xyflow/react`)**, **ELK.js**, **TanStack Query**, **Tailwind CSS 4**, **AWS S3**, despliegue en **Netlify** (runtime Node, sin export estático).

## Requisitos previos

1. Node.js 22+
2. Base MySQL vacía llamada exactamente `family-tree` (creada por vos en DonWeb):

```sql
CREATE DATABASE `family-tree` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

La aplicación **no** crea la base de datos.

## Instalación local

```bash
npm install
cp .env.example .env
# Completar DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL
# Nota: Prisma CLI solo lee `.env` (no `.env.local`). Next.js sí usa `.env.local`.
npm run db:generate
npm run db:migrate:deploy
# opcional, solo desarrollo:
npm run db:seed
npm run dev
```


Usuario demo del seed: `demo@origenes.local` / `Demo1234!`

## Scripts de base de datos

| Script | Uso |
| --- | --- |
| `npm run db:generate` | `prisma generate` |
| `npm run db:migrate:dev -- --name nombre_del_cambio` | Desarrollo: crea y aplica migración |
| `npm run db:migrate:deploy` | Producción / primera instalación |
| `npm run db:migrate:status` | Estado de migraciones |
| `npm run db:seed` | Seed opcional (nunca automático en prod) |

**Reglas:** no usar `prisma db push` como flujo habitual; no modificar migraciones ya aplicadas; no ejecutar migraciones al iniciar la app, en el build ni por request.

## Autenticación

- Better Auth con email/contraseña, sesiones HttpOnly y recuperación por token de un solo uso.
- Rate limiting en login, registro y recuperación.
- La recuperación **no revela** si el email existe.
- Sin SMTP en desarrollo: los mails van a un buzón local en memoria. Inspección: `GET /api/dev/emails` (solo no-producción). **Nunca** se exponen tokens en respuestas de producción.

## Roles

- `OWNER`: administra árbol, miembros e invitaciones; edita; puede eliminar el árbol.
- `EDITOR`: crea/edita personas y relaciones.
- `VIEWER`: consulta.

Usuario de cuenta ≠ persona del árbol (no se vinculan automáticamente).

## Invitaciones

Enlaces reutilizables (7 días), rol `EDITOR` o `VIEWER`, token aleatorio almacenado como hash. Aceptación idempotente. Sin email de invitación en esta versión.

## Fotografías (S3)

Bucket **privado**. Credenciales solo en servidor. Subida con URL firmada; lectura con URL firmada temporal. Se guarda la clave del objeto.

Variables: `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION`, `S3_BUCKET`, `S3_PREFIX`.

### CORS del bucket (ejemplo)

```json
[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedOrigins": ["http://localhost:3000", "https://TU-DOMINIO.netlify.app"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

### IAM mínimo (idea)

- `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject`, `s3:HeadObject` sobre `arn:aws:s3:::BUCKET/trees/*`

Limpieza de cargas pendientes vencidas: `cleanupExpiredUploads()` en `src/lib/services/uploads.ts` (ejecutar a demanda / cron externo; no corre sola en cada request).

## Despliegue en Netlify

- `netlify.toml` usa `@netlify/plugin-nextjs` (runtime Node, no static export).
- Build: `npm run db:generate && npm run build` — **sin** migraciones.
- Migraciones: desde un entorno con acceso a MySQL → `npm run db:migrate:deploy`.
- Configurar las mismas variables de `.env.example` en Netlify.
- `BETTER_AUTH_URL` es la URL pública del sitio: **no** marcarla como secret en Netlify.
- El secrets scanner de Netlify falla con Next porque el bundle de servidor incluye `DATABASE_URL` / `BETTER_AUTH_*`. En `netlify.toml` está `SECRETS_SCAN_ENABLED=false` por eso. Para reactivarlo con excepción fina, en el dashboard agregá `SECRETS_SCAN_OMIT_KEYS=DATABASE_URL,BETTER_AUTH_SECRET,BETTER_AUTH_URL` y volvé a poner `SECRETS_SCAN_ENABLED=true`.

### Conectividad Netlify → MySQL DonWeb

- Abrí el firewall de DonWeb **solo** a los rangos/egress de Netlify que uses, o un IP fijo/proxy seguro.
- Preferí TLS (`sslaccept=strict` u opción equivalente). **No** desactivar la verificación TLS.
- Limitá el pool: en serverless usá `connection_limit` bajo en `DATABASE_URL` (p. ej. 1–5).
- Usuario MySQL exclusivo con permisos mínimos sobre `family-tree`.

## Exportación

- JSON versionado (`formatVersion: 1`): personas y relaciones, sin miembros/invitaciones/credenciales/URLs firmadas/fotos binarias. Al importar se regeneran ids.
- PNG de la pizarra (viewport React Flow). Para fotos privadas, el navegador necesita CORS correcto en el bucket.

## Pruebas

```bash
npm test
npm run lint
npm run build
```

Cobertura unitaria fuerte en reglas familiares, fechas, layout e invitaciones (hash). Integración MySQL: `tests/integration/persistence.test.ts` (se omite sin `DATABASE_URL`).

## Decisiones y supuestos

1. Auth con **Better Auth** + Prisma adapter (MySQL).
2. Layout con ELK layered + nodos auxiliares `family` (solo visuales) para agrupar progenitores compartidos.
3. Posiciones **no** se persisten; viewport sí (localStorage por usuario/árbol).
4. Concurrencia: `SELECT … FOR UPDATE` del árbol + `contentVersion` atómico.
5. Parejas canónicas `personAId < personBId`.
6. Nombre de producto centralizado en `src/lib/brand.ts` (`Orígenes`).
7. Sin WebSockets; refresh 30s + foco + invalidación post-mutación.
8. Prisma 6 (URL clásica MySQL) por estabilidad con el hosting DonWeb.

## Limitaciones reales

- Sin transferencia de OWNER.
- Sin email de invitaciones.
- PNG export depende de CORS/S3 para miniaturas privadas.
- Pruebas de integración MySQL/S3/SMTP quedan pendientes hasta disponer de credenciales.
- Recorte de foto: la UI permite carga vía API firmada; el recorte cuadrado del cliente puede ampliarse sobre el flujo de upload existente.
