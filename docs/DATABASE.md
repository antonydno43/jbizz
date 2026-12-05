# Database

Primary keys: UUID · timestamps: `timestamptz` (UTC) · money: `bigint` minor units · every business table has `org_id` (leading column of its composite indexes).

```mermaid
erDiagram
  organizations ||--o{ memberships : has
  users ||--o{ memberships : joins
  organizations ||--o{ invitations : issues
  organizations ||--o{ contacts : owns
  organizations ||--o{ leads : owns
  contacts ||--o{ leads : "converted to"
  leads ||--o{ tasks : has
  organizations ||--o{ items : owns
  items ||--o{ stock_movements : "ledger of"
  organizations ||--o{ invoices : owns
  contacts ||--o{ invoices : billed
  invoices ||--|{ invoice_items : has
  items ||--o{ invoice_items : "sold as"
  invoices ||--o{ payments : "paid by"
  organizations ||--o{ invoice_counters : "numbers per FY"
  organizations ||--o{ expenses : owns
  organizations ||--o{ audit_logs : records
  organizations ||--o{ engine_command_history : "JAI commands"
  engine_command_history ||--o{ engine_feedback : "rated by"
```

| Relationship | Kind | On delete |
|--------------|------|-----------|
| organization → memberships/contacts/leads/items/invoices/… | 1:N | CASCADE |
| user ↔ organization | M:N via `memberships` | CASCADE |
| invoice → invoice_items | 1:N | CASCADE |
| invoice → payments, contact → invoices, item → stock_movements | 1:N | **RESTRICT** (financial/ledger history is protected) |
| lead → contact, task → lead/contact | N:1 optional | SET NULL |

**Constraints:** status/stage/role CHECKs; `paid ≤ total`; positive payment/expense amounts; `qty_delta ≠ 0`; unique `(org_id, number)` invoices, `(org_id, sku)` items, `(org_id, reference)` payments, `(org_id, user_id)` memberships.
**Append-only:** `stock_movements`, `audit_logs` (triggers + privilege revokes in the Supabase migration).
**Sensitive fields:** `users.password_hash`, `sessions.token_hash`, `invitations.token_hash`, contact PII (email/phone/GSTIN).
**Retention (policy to implement):** audit logs 7 years (financial), login_events 180 days, JAI history 12 months, sessions until expiry.
**Index strategy:** `(org_id, …)` composites matching list filters; trigram GIN on `contacts.name` (Supabase migration) for fuzzy search.
**Partition strategy (future):** hash/range-partition `audit_logs`, `stock_movements`, `activities`, `messages` by `(org_id hash, created_at month)` once > 50M rows each.
**Not yet modelled:** see `supabase/APPLY_ORDER.md` ("Tables not yet created").
