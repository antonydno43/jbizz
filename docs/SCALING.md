# Scaling notes

* **Stateless app:** sessions/tenant context in PostgreSQL; no in-memory state (safe on Vercel serverless).
* **Connections:** `pg` Pool per instance — front with PgBouncer / Supabase pooler on serverless.
* **Hot queries:** all list/report queries filter on `(org_id, …)` indexes. Dashboard aggregates are computed live with indexed range scans; **rollup tables (`daily_org_metrics`) are not built yet** — introduce when a tenant exceeds ~200k invoices.
* **Bottlenecks to expect:** dashboard aggregates, ILIKE search (add trigram indexes in Drizzle path as in the Supabase migration), offset pagination at depth (move to keyset), audit_logs growth.
* **Capacity assumptions (unverified, no load test run):** ≈ 5–20 KB of rows per invoice incl. lines; 10k active orgs × 3k invoices/yr ≈ 30M invoices/yr.
* **Partitioning plan:** range by month (+ hash by `org_id`) for `audit_logs`, `stock_movements`, future `messages`/`activities`.
* **Sharding path:** all tables lead with `org_id`, so tenants can be moved to shards by `org_id` with a directory table; no cross-tenant joins exist.
* **Load testing:** k6 scripts are **not** written yet; no performance numbers are claimed.
