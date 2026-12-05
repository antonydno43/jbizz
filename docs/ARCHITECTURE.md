# Architecture

```
src/
  app/            routes (Server Components by default), server actions in app/actions
  components/     design-system primitives, shell, JAI console (client)
  config/         env validation, plans, module registry (nav + permissions)
  db/             Drizzle schema + pooled client (sandbox runtime)
  engine/jai/     deterministic intelligence engine (pure) + server.ts (DB-aware plan/confirm/learn)
  lib/            money (integer minor units), dates (timezone-aware), India (GSTIN, state codes)
  server/
    auth/         sessions, tenant context (requireContext)
    domain/       business services: invoices, inventory, crm, limits, reports, queries, audit, gst (pure)
    permissions/  one permission matrix
    security/     password policy/hashing/breach check
  styles/         tokens.css (design tokens)
supabase/         manual migrations, rollbacks, tests, APPLY_ORDER.md
tests/            unit (pure logic + JAI gate), integration (real PostgreSQL)
```

**Request path:** page/action → `requireContext(permission)` (authenticates, resolves the org from the user's membership rows, checks the role) → domain service
(takes an `Actor {orgId,userId}`; every query filters by `org_id`; mutations in a transaction; audit entry) → database.

**JAI path:** text → `parseCommand` (pure) → `plan()` (validate entities against the DB, check role) → proposal row → user confirms → `confirm()` → same domain services → audit.

**Module registry:** `src/config/modules.ts` is the single list of navigable modules and the permission needed; the shell and mobile navigation read it.
