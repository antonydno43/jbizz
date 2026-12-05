# Deployment

**Build:** `npm run build` · **Start:** `npm run start` · **Output:** Next.js default (`.next`) · Node 20+.
**Vercel:** import the GitHub repo; set `DATABASE_URL` (pooled), `NEXT_PUBLIC_APP_URL`; framework preset *Next.js*. **Migrations are never run during deployment.**
**Database (current runtime = Drizzle):** apply `npx drizzle-kit push` manually against an empty database for the first deploy (or adopt generated SQL migrations); this is a *sandbox-oriented* path — see `DECISIONS.md` D-001.
**Database (Supabase target):** follow `supabase/APPLY_ORDER.md`.
**Cron:** none yet. When added: `vercel.json` `crons` + `Authorization: Bearer $CRON_SECRET` check.
**Webhooks:** none yet (Razorpay/WhatsApp/Resend planned with signature verification + replay protection).
**Domains/previews:** Vercel preview per PR uses a *preview* database; production uses its own.
**CI:** `.github/workflows/ci.yml` (lint, typecheck, unit incl. JAI gate, integration on a Postgres service, audit, build), `codeql.yml`, `gitleaks.yml`, Dependabot.
