# Project audit (performed before any change)

| Item | Finding |
|------|---------|
| Classification | **A — empty repository** (a bare Next.js starter) |
| Framework | Next.js 16.4 (App Router), React 19, TypeScript strict, Tailwind CSS 4 |
| Package manager | npm (`package-lock.json`); **no pnpm** present |
| Database | Drizzle ORM + `pg` against a local PostgreSQL (`DATABASE_URL`); empty `src/db/schema.ts` |
| Supabase | **None**: no client, no config, no `supabase/` folder |
| Migrations | **None existed** — so no existing migration was modified |
| Auth / API / components | None (only `/api/health` and a placeholder home page) |
| Integrations | None |
| Git | **Not a git repository** (no history, branch or remote at audit time) |
| Vercel / CI | No `vercel.json`, no workflows |
| Existing user work | Nothing to preserve beyond the starter; the placeholder page was replaced |

## Consequences
* The spec's Supabase/pnpm stack could not be adopted verbatim in this sandbox: the platform provides Drizzle + local PostgreSQL and no Supabase project. See `DECISIONS.md` D-001/D-002.
* Because there was no history, no migration or file belonging to the user was overwritten.
