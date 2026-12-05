# API reference

Mutations are **Server Actions** (`src/app/actions/*`), not public REST endpoints.

| Endpoint | Method | Auth | Description |
|---|---|---|---|
| `/api/health` | GET | none | `{ok:true}` if the database answers `select 1` |
| `/api/export/invoices?from&to` | GET | session + `reports.read` | CSV of invoices for the active org; audited as `export.invoices`; `Cache-Control: no-store` |

Server actions are described by their domain services in `src/server/domain/*` (input validated with zod, tenant from the session, errors as `DomainError` messages).
Webhook and cron routes are not implemented yet.
