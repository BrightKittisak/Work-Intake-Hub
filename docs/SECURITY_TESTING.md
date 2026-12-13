# Security Testing Documentation

## 1. Test Coverage Matrix

| Security Area | Test File | Verified Scenarios |
| --- | --- | --- |
| Broken Access Control (RBAC) | `tests/security.integration.test.ts` | Unauthenticated `GET /api/requests` (`401`); `EMPLOYEE` & `STAFF` blocked from `/api/admin/*` (`403`); public `/api/auth/register` rejects `role: "ADMIN"` (`400`) and enforces `EMPLOYEE`. |
| IDOR Prevention | `tests/security.integration.test.ts` | Employee 2 blocked from reading, editing, or downloading Employee 1's request (`403`); Staff blocked from updating unassigned requests (`403`). |
| Authentication & Sessions | `tests/security.integration.test.ts`, `tests/security.unit.test.ts` | `HttpOnly` cookie attributes; password strength enforcement; `bcrypt` hashing with no hash leakage; first-run setup permanently locked after completion (`403`); logout session invalidation (`401`). |
| Input Validation & NoSQL Injection | `tests/security.unit.test.ts`, `tests/security.integration.test.ts` | Strict Zod schemas reject invalid lengths/roles/unknown keys; `$gt`/`$where`/`__proto__` keys rejected with `400`. |
| XSS & Safe Rendering | `src/components/*`, `tests/security.integration.test.ts` | Plain-text React bindings across all views; attachment downloads include `Content-Security-Policy: sandbox` and `X-Content-Type-Options: nosniff`. |
| CSRF Protection | `tests/security.integration.test.ts` | Mutating requests missing `X-Requested-With: XMLHttpRequest` rejected with `403`. |
| Rate Limiting | `tests/security.unit.test.ts`, `tests/security.integration.test.ts` | Burst login attempts beyond threshold return `429` with `Retry-After`. |
| File Upload & Path Confinement | `tests/security.unit.test.ts`, `tests/security.integration.test.ts` | Magic-byte mismatch (`<script>` in `.png`), SVG, double extensions (`.php.png`), and >2 MB files rejected (`400`); `safeResolvePath` neutralizes `../../etc/passwd`. |
| AI Security & PII Redaction | `tests/security.unit.test.ts`, `tests/security.integration.test.ts` | Thai ID, phone, email, and secrets masked before AI; prompt injection flagged and logged; AI never auto-approves or closes requests. |
| Audit Logging & Sensitive Exposure | `tests/security.integration.test.ts` | Denied IDOR/upload/injection events logged with timestamps and actors; passwords and hashes scrubbed/absent from logs and responses. |

## 2. Running the Security Tests

```bash
npx --yes tsx --test tests/security.unit.test.ts tests/security.integration.test.ts
```

Run dependency vulnerability audit:

```bash
bun audit
```
