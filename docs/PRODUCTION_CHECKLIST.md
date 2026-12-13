# Production Deployment Checklist

Complete every item below before exposing the application to real organizational traffic. Do not treat this application as fully production-secure until independent security testing and infrastructure hardening are completed.

## Infrastructure & Transport
- [ ] Terminate TLS 1.2+ / HTTPS at the reverse proxy or load balancer and redirect all HTTP traffic to HTTPS.
- [ ] Set `NODE_ENV=production` and build frontend assets via `npm run build` before starting `npm start`.
- [ ] Configure `trust proxy` to match the exact number of trusted reverse proxies in front of Express.
- [ ] Restrict outbound network egress to allow only authorized Google Gemini API endpoints if Live AI is enabled.

## Secrets & Credentials
- [ ] Store `GEMINI_API_KEY` and `ADMIN_BOOTSTRAP_PASSCODE` in a managed secrets vault (never commit `.env` files).
- [ ] Complete or lock first-run Admin setup immediately upon deployment, and rotate bootstrap credentials.
- [ ] Review `.env.example` and verify no client-side `VITE_*` variables hold sensitive keys.

## Persistence & Storage
- [ ] Replace the in-memory `AppStore` with a managed database (e.g., PostgreSQL with parameterized queries or Firestore with strict security rules) and encrypted-at-rest session/audit storage.
- [ ] Mount `.secure_uploads/` on non-executable object storage or isolated volume with antivirus scanning, separate from webroot.
- [ ] Configure automated backups and retention enforcement jobs matching the PDPA schedule (24 months for closed tickets, 60 months for audit logs).

## AI Governance & Privacy (PDPA)
- [ ] Obtain legal/DPO sign-off on PDPA privacy notice, AI processing disclosure, and data processing agreement with external AI providers.
- [ ] Periodically review `AI_PROMPT_INJECTION_DETECTED` and `IDOR_*` events in the Admin Audit Log.

## Verification Before Go-Live
- [ ] Run automated security test suite (`npx --yes tsx --test tests/security.unit.test.ts tests/security.integration.test.ts`).
- [ ] Run dependency vulnerability audit (`bun audit`) and update any flagged packages.
- [ ] Commission an independent penetration test and SAST/DAST scan against the staging environment.
