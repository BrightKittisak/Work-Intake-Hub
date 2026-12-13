# Secure Configuration Guide

## 1. Environment Variables

Configure all secrets via server-side environment variables (never prefix private secrets with `VITE_`).

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Optional | Empty (Demo AI) | Server-side API key for `@google/genai`. Never exposed to client bundles. |
| `AI_MODE` | Optional | `auto` | Set to `demo` to force deterministic local triage without outbound AI calls. |
| `MONGODB_URI` | Optional (Prod) | Empty (Memory) | Server-side MongoDB connection string for persistent users, TTL sessions, requests, SOPs, PDPA & audit logs. |
| `MONGODB_DB_NAME` | Optional | `employee_request_db` | Target MongoDB database name. |
| `ADMIN_BOOTSTRAP_PASSCODE` | Optional | Empty | Initial Admin password (>=10 chars, upper/lower/number/symbol). If unset, use the one-time first-run UI setup. |
| `SESSION_IDLE_MINUTES` | Optional | `120` | Sliding session idle timeout in minutes (clamped between 5 and 480). |
| `APP_URL` | Production | Runtime injected | Public HTTPS origin of the deployed application. |
| `NODE_ENV` | Production | `development` | Set to `production` to serve compiled static assets from `dist/`. |

## 2. Session & Cookie Defaults

- Session identifiers are 256-bit cryptographically random tokens (`crypto.randomBytes(32)`) stored only on the server.
- Cookies are issued with `HttpOnly`, `SameSite=None`, `Secure`, and `Partitioned` attributes when served over HTTPS (or `localhost`), preventing JavaScript `document.cookie` access while supporting secure cross-site iframe previews.
- Absolute session lifetime is capped at 8 hours with a 2-hour sliding idle timeout.
- State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require `X-Requested-With: XMLHttpRequest` and matching `Origin` host headers.

## 3. Password & Lockout Policy

- Passwords are hashed using `bcryptjs` with work factor `12`.
- Minimum complexity: 10–128 characters, including uppercase, lowercase, numeric, and special characters.
- Repeated failed sign-ins (5 attempts) trigger a 15-minute temporary account lock and return generic error messages to avoid account enumeration.

## 4. File Upload Confinement

- Allowed extensions: `.png`, `.jpg`, `.jpeg`, `.webp`, `.pdf` (maximum 2 MB).
- Files are verified against binary magic bytes (`%PDF-`, PNG, JPEG, RIFF/WEBP) and stored in `.secure_uploads/` outside public static directories.
- Downloads are served exclusively through `GET /api/requests/:id/attachment` after session and RBAC ownership validation, with `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy: sandbox`.
