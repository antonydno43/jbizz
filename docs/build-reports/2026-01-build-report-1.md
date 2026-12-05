# Build report 1 — foundation, core modules, JAI (phases 0–2 complete; 1,3,4,5,7,8 partial)

**Changed/added:** everything (empty repo). Key areas: `src/server/domain/*`, `src/engine/jai/*`, `src/app/**`, `supabase/**`, `docs/**`, `tests/**`, `.github/**`.
**New migrations (manual):** `supabase/migrations/20260101000000_jbizz_core_schema_and_rls.sql` (+ rollback). **Nothing was applied to any Supabase project.**
**Env vars:** `DATABASE_URL` (required); the rest optional/planned (see `docs/ENVIRONMENT.md`).
**Dashboard setup:** none required for the current runtime. For the Supabase path see `supabase/APPLY_ORDER.md`.
**Tests run:** unit 48/48 (GST, money, dates, status machine, WAC, passwords, RBAC, JAI parse/entities/fuzzy/insights/compose + quality gate) · integration 13/13 on real PostgreSQL (gapless numbering under concurrency, row-locked stock, payment idempotency, tenant isolation, JAI propose→confirm, replay safety, RBAC denial) · Supabase migration applied + 14 RLS assertions passed in a **scratch local DB with stubbed auth**.
**Not run:** Playwright, k6, pgTAP file (`supabase/tests/rls_isolation.test.sql`), CodeQL, real Supabase, browser/mobile/a11y audits.
**Known limitations:** see `docs/SECURITY.md` (not implemented list), `docs/PAGE_INVENTORY.md` (not built list), `docs/DECISIONS.md` D-001…D-012.
**Next phase:** Supabase adapter + Supabase Auth/MFA → jobs + Razorpay → quotes/credit notes/PDF → messaging → i18n → E2E/k6.
