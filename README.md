# JBizz Business Suite — powered by JAI

CRM, GST invoicing, payment tracking, inventory and **JAI** (a deterministic, in-house assistant for English / Hindi / Hinglish) on Next.js 16, TypeScript, Tailwind and PostgreSQL.

> **Status:** an early but working core — not the full brief. Read `docs/FEATURE_MATRIX.md`, `docs/PAGE_INVENTORY.md` and `docs/SECURITY.md` for exactly what exists and what does not.

## Run locally
```bash
npm ci
cp .env.example .env            # set DATABASE_URL
npx drizzle-kit push            # creates tables in YOUR local/disposable database
npm run dev
```
## Test
```bash
npx vitest run tests/unit         # pure logic + JAI quality gate
npx vitest run tests/integration  # needs DATABASE_URL (real PostgreSQL)
npm run lint && npx tsc --noEmit && npm run build
```
## Database migrations for Supabase
Never automatic. See `supabase/APPLY_ORDER.md`.

Docs index: `docs/` (architecture, decisions, security, database, JAI, scaling, deployment, environment, brand, page inventory).
