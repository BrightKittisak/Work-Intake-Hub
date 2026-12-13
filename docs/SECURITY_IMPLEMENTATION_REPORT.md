# Security Implementation Report

## 1. Security Controls Implemented

- **Backend Authentication & Session Hardening (`server/auth.ts`, `server/app.ts`)**:
  - Password hashing with `bcryptjs` (`SALT_ROUNDS = 12`) and strong password policy enforcement (>=10 characters, uppercase, lowercase, digit, special character).
  - Cryptographically random 256-bit server-side session tokens stored in memory and delivered via `HttpOnly; Secure; SameSite=None; Partitioned` cookies (with `SameSite=Lax` fallback on plain HTTP non-localhost).
  - Sliding idle session timeout (default 120 minutes), 8-hour absolute session cap, brute-force account lockout (5 failed attempts -> 15-minute cooldown), constant-time unknown-user comparison, and server-side session invalidation on logout.
  - One-time first-run Admin setup flow that locks permanently once initialized.
- **Server-Side RBAC & Ownership Isolation (`server/store.ts`, `server/app.ts`)**:
  - Three enforced roles: `EMPLOYEE` (own requests & permitted title/description edits only), `STAFF` (assigned requests & allowed status updates only, with minimized response projection), and `ADMIN` (full triage, staff assignment, category/department governance, analytics, audit logs, and PDPA fulfillment).
  - Public registration strictly enforces `EMPLOYEE` role and rejects client-supplied privileged role fields via `.strict()` Zod schemas.
- **API Input Validation, Injection & Rate Limiting (`server/security.ts`, `server/validation.ts`)**:
  - All endpoints validate payloads with strict Zod schemas.
  - Middleware rejects `$`-prefixed NoSQL operator keys and `__proto__`/`constructor`/`prototype` prototype-pollution keys across JSON bodies and query parameters.
  - Sliding-window rate limiters protect auth, AI-backed endpoints, and general API routes (`429 Too Many Requests`).
  - CSRF protection verifies `X-Requested-With: XMLHttpRequest` and `Origin` host matching on all mutating API routes.
  - Secure global error handler omits stack traces and internal paths from API error responses.
- **File Upload Validation & Confinement (`server/security.ts`, `server/app.ts`)**:
  - Memory-buffered uploads validated against extension allowlist (`.png`, `.jpg`, `.jpeg`, `.webp`, `.pdf`), double-extension blocklist, 2 MB size cap, and actual binary magic bytes.
  - Files are written outside webroot (`.secure_uploads/`) using `safeResolvePath` confinement and downloaded only via RBAC-checked `/api/requests/:id/attachment` with `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, and `Content-Security-Policy: sandbox`.
- **AI Security Controls (`server/aiService.ts`)**:
  - Server-side `@google/genai` integration (`gemini-4-hydrogen`); no API keys or AI SDK imports exist in client code.
  - `redactPiiForAi` masks Thai National IDs, emails, phone numbers, financial accounts, passwords, and API tokens prior to AI processing.
  - Untrusted employee text is isolated inside `<untrusted_employee_text>` delimiters with explicit non-command system instructions, injection pattern detection (`detectPromptInjection`), and strict JSON output schema validation.
  - AI never directly approves, closes, or assigns requests; all requests enter `รอตรวจสอบ` with `aiReviewedByAdmin: false` until an Admin explicitly confirms.
- **Audit Logging & PDPA Privacy Design (`server/store.ts`, `src/components/PdpaPrivacyCenter.tsx`)**:
  - Structured audit log capturing `userId`, `actorName`, `actorRole`, `action`, `resourceType`, `resourceId`, `timestamp`, `previousValue`, `newValue`, and `result`, automatically scrubbing password/secret/token keys.
  - PDPA Privacy Center displaying collection notice, retention schedule, AI processing purpose, self-service JSON data export (`/api/pdpa/my-data`), and Data Access/Erasure request workflow with real user/request PII anonymization upon Admin completion.

## 2. Threats Addressed

- **Broken Access Control & Privilege Escalation**: Blocked by server-side `requireAuth`/`requireRole` middleware and strict Zod schemas rejecting role injection during registration.
- **IDOR (Insecure Direct Object Reference)**: Blocked by verifying `employeeId === user.id` (for `EMPLOYEE`) and `assignedStaffId === user.id` (for `STAFF`) on every read, edit, comment, status update, and attachment download.
- **Credential Theft & Brute Force**: Mitigated with `bcrypt` hashing, account lockout, constant-time dummy comparison, and `HttpOnly` cookie transport.
- **CSRF & Cross-Origin Mutation**: Mitigated via `Origin` verification and required `X-Requested-With` custom header.
- **Stored/Reflected XSS & Active File Execution**: Mitigated via React plain-text bindings, CSP headers, magic-byte upload checks blocking SVG/HTML, and `sandbox` CSP on downloads.
- **NoSQL / Prototype Pollution & Path Traversal**: Mitigated by recursive key inspection and `path.resolve` prefix confinement.
- **Prompt Injection & PII Leakage to AI**: Mitigated by pre-AI PII redaction, prompt delimiters, injection detection logging, and mandatory human-in-the-loop approval.

## 3. Remaining Limitations

- **In-Memory Store**: User accounts, sessions, requests, and audit logs currently reside in server process memory and reset on server restart unless backed by a persistent database (such as PostgreSQL or Firestore).
- **Single-Node Rate Limiter & Session Store**: Multi-instance horizontal scaling requires a shared store (e.g., Redis) for sessions, lockouts, and rate limits.
- **External AI Key Availability**: When `GEMINI_API_KEY` is omitted or `AI_MODE=demo`, triage uses the deterministic rule-based engine rather than live Gemini inference.
- **No Independent Penetration Test Yet**: Controls have been verified with automated internal tests only; independent third-party testing is required prior to production launch.

## 4. Security Tests Performed

- Executed `npx --yes tsx --test tests/security.unit.test.ts tests/security.integration.test.ts` (9/9 passing):
  - Unit tests covering PII redaction, prompt injection detection, NoSQL/prototype key filtering, magic-byte file verification, path traversal confinement, password strength, and sliding-window rate limiting.
  - End-to-end HTTP integration tests covering unauthenticated rejection, bcrypt setup & lock, registration role-escalation rejection, CSRF enforcement, NoSQL payload rejection, malicious file upload rejection, cross-employee/cross-staff IDOR prevention, attachment download headers, AI non-auto-approval, PDPA export, audit log scrubbing, logout invalidation, and rate limiting (`429`).
- Executed `bun audit` across 312 packages with zero reported vulnerabilities.

## 5. Recommendations Before Real-World Deployment

1. Migrate `AppStore` persistence to an encrypted managed database (PostgreSQL/Firestore) and move `.secure_uploads/` to private object storage with malware scanning.
2. Enforce HTTPS-only ingress, configure trusted reverse-proxy hops, and manage secrets (`GEMINI_API_KEY`, `ADMIN_BOOTSTRAP_PASSCODE`) in a cloud secret manager.
3. Add MFA (TOTP/WebAuthn) for `ADMIN` accounts and centralized SIEM log forwarding for audit events.
4. Schedule an independent security assessment and penetration test before onboarding live employee records.
