# Engineering decisions

**D-001 Runtime database = Drizzle + PostgreSQL; Supabase delivered as manual SQL.** The sandbox (and `build_and_start`) bootstraps a
local PostgreSQL and uses Drizzle. No Supabase project is reachable. The app therefore runs on `src/db/schema.ts`; the Supabase-targeted
equivalent with RLS is in `supabase/migrations/…` for the owner to apply manually. The two are kept structurally parallel (same table/column names);
differences: Supabase uses `auth.users` + `profiles`, the sandbox has `users`/`sessions`/`login_events`. A Supabase adapter (Supabase Auth +
PostgREST/`supabase-js` server client, RLS as the security boundary) is the next step. **Until it exists, tenant isolation in the running app is enforced
in the application layer (every query filters by a server-verified `org_id`), not by RLS.** This is the biggest known gap versus the spec.

**D-002 npm instead of pnpm.** The platform lockfile is npm; switching would risk the managed build. Lockfile is committed.

**D-003 Custom session auth in the sandbox.** Supabase Auth is unavailable, so passwords use Node `scrypt`, sessions are random 256-bit tokens stored only as SHA-256
hashes, cookies are HttpOnly + SameSite=Lax (+Secure behind HTTPS). This deviates from "do not implement custom password storage"; it should be replaced by Supabase Auth (D-001).
MFA, email verification, password reset, recovery codes and Turnstile are **not implemented**.

**D-004 Money = integer minor units in JS `number`.** Safe up to 2^53 paise (≈ ₹90 trillion); every multiplication is guarded by `assertSafeMinor`. DB columns are `bigint`. Amounts parsed from
text use BigInt fixed-point. No floating-point currency math anywhere.

**D-005 JAI is deterministic and in-house.** No LLM SDK or API. Hindi/Hinglish are normalised to canonical English tokens via a dictionary; intents use weighted rules. See `JAI_ARCHITECTURE.md`.

**D-006 Execution model for JAI.** `plan()` never writes business data (it only logs a command row). `confirm()` re-validates a zod payload, re-checks the role, atomically claims the proposal
(`proposed → executing`) so replays cannot double-execute, then calls the same domain services as the UI.

**D-007 Server Actions + redirects for feedback.** Forms post to server actions (Next.js enforces Origin checks = CSRF protection) and redirect with `?ok=`/`?error=` messages; no client state libraries.

**D-008 Lists use offset pagination (25/page)** for now; keyset pagination is planned for large tables (see `SCALING.md`).

**D-009 CSP keeps `script-src 'unsafe-inline'`** because Next injects inline bootstrap scripts; moving to nonce-based CSP via a request proxy is tracked as hardening work.

**D-010 Plans are configuration (`src/config/plans.ts`)** and enforced in the domain layer; DB-level enforcement and a `plans` table come with the billing migration.

**D-011 Invitations show a copy-able link** (no email provider configured). The token is shown once and only its hash is stored.

**D-012 Invoice numbers are assigned at draft creation** (counter row + invoice in one transaction ⇒ gapless). Voiding keeps the number (standard GST practice).
