# Page inventory — 47 routes implemented (of ~130 in the original brief)

Legend — Tests: **I** = covered by integration tests of the underlying domain service, **U** = unit tests, **B** = verified by production build only (no browser E2E yet). All app pages have: loading skeleton (`app/loading.tsx`), error boundary (`app/error.tsx`), empty states where lists apply, responsive layout (sidebar → drawer + bottom nav).

| Route | Purpose | Roles / permission | DB | JAI | Tests |
|---|---|---|---|---|---|
| `/` `/features` `/pricing` `/security` `/privacy` `/terms` | Public site (honest Available/Roadmap labels) | public | — | showcase | B |
| `/sign-in` `/sign-up` | Auth | public | users, sessions, login_events | — | U (password) B |
| `/accept-invitation` | Join org via token | signed-in | invitations, memberships | — | B |
| `/onboarding` | Create org (no demo data) | signed-in | organizations, memberships | — | B |
| `/app` | Dashboard: KPIs, date filters, charts, JAI briefing | dashboard.read | invoices, payments, leads, items, tasks, audit | briefing | I |
| `/app/search` | Global search (permission-aware) | any member | contacts, leads, invoices, items, tasks | — | B |
| `/app/crm/leads` `/new` `/[leadId]` | Leads, scoring, stage, convert, tasks | crm.read / crm.write | leads, tasks, contacts | lead insight | I U |
| `/app/crm/pipeline` | Kanban by stage | crm.read | leads | — | B |
| `/app/crm/contacts` `/new` `/[contactId]` | Customers with duplicate detection | crm.read / crm.write | contacts, invoices | find/summarize | I |
| `/app/crm/tasks` | Tasks & follow-ups | crm.read / crm.write | tasks | schedule_followup | I |
| `/app/sales/invoices` `/new` `/[invoiceId]` | GST invoices, send, void, record payment | sales.read / sales.write / payments.write | invoices, invoice_items, payments, counters | create_invoice, record_payment | I U |
| `/app/sales/payments` | Payment list | sales.read | payments | — | I |
| `/app/sales/expenses` `/new` | Expenses + approval | sales.read / expenses.write / expenses.approve | expenses | create_expense | B |
| `/app/sales/tax-summary` | GST summary by HSN/rate | reports.read | invoices, invoice_items | show_report | B |
| `/app/inventory/items` `/new` `/[itemId]` | Items, stock adjust, ledger | inventory.read / write | items, stock_movements | check_stock, add_stock | I |
| `/app/inventory/stock-movements` `/reorder` `/valuation` | Ledger, reorder advice, valuation | inventory.read | items, stock_movements, invoice_items | suggest_reorder | U B |
| `/app/reports` `/sales` `/receivables` | Report centre, sales, ageing (+CSV export `/api/export/invoices`) | reports.read | invoices, payments | analyze_revenue | B |
| `/app/jai` `/command-history` `/insights` `/forecasts` | JAI workspace, history, insights, forecast | jai.use | engine_*, many | — | I U |
| `/app/team/members` `/invitations` `/audit-log` | Roles, invites, audit | team.read / team.manage / audit.read | memberships, invitations, audit_logs | — | U |
| `/app/settings/organization` `/integrations` `/usage` `/profile` | Settings, integration status, plan usage, sessions | member (edit: settings.manage) | organizations, sessions | — | B |
| `/api/health` `/api/export/invoices` | Health check, audited CSV export | — / reports.read | — | — | B |
| `/robots.txt` `/sitemap.xml` | SEO | public | — | — | B |

**Not built (from the brief):** quotes/orders/credit notes/recurring invoices, companies, custom fields, lead forms, CSV import, sequences, calendar, suppliers/purchases/transfers/barcode, all messaging pages,
automation pages, scheduled/custom reports, MFA/session pages under `/auth/*`, onboarding sub-steps, billing/plans/data-export/privacy settings, `/internal-admin/*`, `/p/*` customer-facing pages, `/status`, `/changelog`, `/about`, `/contact`, `/faq`, `/cookies`, per-feature marketing pages.
