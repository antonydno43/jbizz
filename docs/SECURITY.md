# Security

No application is "unhackable". JBizz uses defence in depth, and this document states honestly what exists and what does not.

## Implemented
* **Tenancy:** all business tables carry `org_id`; the active org is resolved server-side from membership rows (the `jb_org` cookie is only a preference and is verified every request); every domain query filters by `org_id`. Integration tests prove cross-tenant reads/writes fail.
* **RBAC:** one matrix (`src/server/permissions/matrix.ts`); roles come from the database, never the browser. No self-role-change; only owners create owners; last owner protected.
* **Passwords:** scrypt (N=16384) with per-hash salt, constant-time compare, equalised work for unknown emails, policy (≥10 chars, mixed), HIBP k-anonymity breach check (fails open if unreachable).
* **Sessions:** 256-bit random token, only SHA-256 stored; HttpOnly, SameSite=Lax, Secure when HTTPS; logout-everywhere; session list.
* **Brute force:** DB-backed throttle (8 failures/15 min per email, 25 per IP). No account enumeration in sign-in/sign-up messages.
* **CSRF:** Next.js Server Actions Origin verification; mutations only via actions; GET export routes are read-only.
* **Open redirects:** `next` parameter restricted to same-site absolute paths.
* **Headers:** CSP (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri`, `form-action 'self'`), HSTS, nosniff, Referrer-Policy, Permissions-Policy, COOP, CORP, X-Frame-Options.
* **Input validation:** zod / explicit parsing on every action; money parsed from strings; CSV export neutralises formula injection.
* **Audit:** append-only audit trail for invoices, payments, stock, team, exports, JAI executions.
* **Invitations:** hashed single-use tokens, 7-day expiry, email-bound, revocable, uniform failure message.
* **JAI:** no SQL/code execution, role re-check on confirm, atomic claim prevents replay, tenant-scoped history/feedback.
* **Supabase RLS (authored, manual):** forced RLS on all 17 tables, private SECURITY DEFINER helpers with empty `search_path`, anon has zero privileges, append-only triggers, self-promotion blocked. Verified in a **scratch Postgres with a stubbed `auth` schema** (14 assertions). Not verified on real Supabase.

## NOT implemented (do not assume protection)
MFA/TOTP & recovery codes · email verification & password reset · Turnstile · Upstash/IP edge rate limiting · nonce-based CSP · encryption of integration credentials (AES-256-GCM helper not yet written) · webhook signature verification (no webhooks yet) · file uploads & malware scanning · step-up auth · DPDP/GDPR export & deletion tooling · internal admin console · Playwright/security E2E suites · CodeQL results (workflow provided, not yet run).

## STRIDE summary (implemented surface)
| Threat | Example | Mitigation | Residual |
|--------|---------|-----------|----------|
| Spoofing | Credential stuffing | Throttle, scrypt, breach check, no enumeration | No MFA |
| Tampering | Altering another tenant's invoice by id | `org_id` filter in every query; integration-tested | RLS not active at runtime (D-001) |
| Repudiation | Denying a payment edit | Audit log | Audit rows deletable by DB owner in the sandbox schema (Supabase migration adds append-only triggers) |
| Info disclosure | IDOR via UUID, verbose errors | Org-scoped lookups; sanitized errors (`userMessage`) | — |
| DoS | Expensive reports | Pagination, indexes | No edge rate limiting |
| Elevation | Staff promotes self | Matrix + `canManageMember` + RLS policies | — |
| JAI-specific | Prompt-style injection to run actions | No generative model; fixed intent set; zod payload; confirm; role re-check | Mis-parse risk mitigated by confirmation cards |

## Incident-response checklist
1. Contain: rotate `DATABASE_URL`/secrets, revoke sessions (`delete from sessions`), disable affected org.
2. Assess using `audit_logs` and `login_events`. 3. Notify affected customers as required (DPDP/GDPR timelines). 4. Fix + add a regression test. 5. Post-mortem.

## Recovery
Restore from the latest PostgreSQL/Supabase backup; replay is not possible for append-only ledgers, so verify `items.stock_qty` equals `sum(stock_movements.qty_delta)` after restore.

## Security review checklist (per PR)
New table has `org_id` + RLS + policy test · new action calls `requireContext(permission)` · input validated · no secrets in logs · audit entry for sensitive writes.
