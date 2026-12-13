# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Client-Only Architecture | `src/App.tsx` | 1 | Application lacked a server-side authentication boundary and role enforcement. | High | Fixed | Added Express backend (`server/app.ts`) enforcing session cookies, bcrypt authentication, and server-side RBAC for `EMPLOYEE`, `STAFF`, and `ADMIN`. |
| Missing IDOR Controls | `server/app.ts` | 436 | Direct request lookups and edits needed strict ownership and assignment verification. | High | Fixed | Enforced `employeeId` ownership checks for employees and `assignedStaffId` checks for staff across read, edit, comment, and attachment download endpoints. |
| AI PII Exposure & Auto-Action Risk | `server/aiService.ts` | 53 | Raw employee text could include Thai IDs, phone numbers, emails, or prompt-injection payloads. | High | Fixed | Added server-side PII/secret redaction, untrusted-text delimiters, injection detection logging, and strict human-only approval before status/assignment changes. |
| Unsafe File Upload Handling | `server/security.ts` | 152 | Uploaded attachments needed binary verification and isolated storage outside static web paths. | High | Fixed | Added magic-byte inspection, double-extension blocking, 2 MB cap, confined storage in `.secure_uploads/`, and RBAC-gated downloads with `sandbox` CSP. |
| Missing Injection & CSRF Guards | `server/app.ts` | 88 | JSON payloads and cookie-authenticated mutations required operator filtering and CSRF checks. | Medium | Fixed | Added recursive `$` / `__proto__` key blocking, strict Zod schemas, `Origin` + `X-Requested-With` CSRF enforcement, and sliding-window rate limiters. |
| Missing Audit Trail & PDPA Controls | `server/store.ts` | 145 | Administrative/security actions and PDPA rights lacked traceable logging and erasure support. | Medium | Fixed | Implemented scrubbed Audit Logs and PDPA policy, data export, and erasure anonymization workflows. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server/aiService.ts` | Gemini API key is accessed solely via `process.env.GEMINI_API_KEY` on the server and never sent to the browser. |
| Session Cookies | `server/auth.ts` | Random 256-bit session IDs are issued as `HttpOnly; Secure; SameSite=None; Partitioned` cookies with sliding and absolute timeouts. |
| Password Storage | `server/app.ts` | User passwords are validated for complexity and hashed using `bcryptjs` (cost 12) without leaking hashes in responses or logs. |

## PoC Verification

### Unverified Cross-Employee Request & Attachment Access (IDOR)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-user data and attachment access |
| Impact | High |
| Affected File | `server/app.ts:436` |
| Test Scenario | Employee 2 requests `GET /api/requests/<emp1_id>`, `PATCH /api/requests/<emp1_id>/employee`, and `GET /api/requests/<emp1_id>/attachment` using their own session cookie. |

#### How It Was Fixed
Every request-scoped route resolves the caller strictly from the server-side session cookie and calls `store.canUserAccessRequest(user, target)` (requiring `employeeId === user.id` for `EMPLOYEE` and `assignedStaffId === user.id` for `STAFF`) before returning any data or file stream.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request enters `GET /api/requests/:id` with Employee 2's cookie | `requireAuth` resolves `user.id = emp2` |
| 2 | `store.canUserAccessRequest(emp2, target)` checks `target.employeeId === emp2.id` | Evaluates to `false` |
| 3 | Server logs `IDOR_REQUEST_ACCESS_BLOCKED` and responds with HTTP `403` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Automated integration tests confirm cross-employee and unassigned-staff access attempts are rejected with HTTP 403 and recorded in the audit log.
