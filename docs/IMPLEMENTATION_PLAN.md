# Implementation plan & status

| Phase | Scope | Status |
|-------|-------|--------|
| 0 Foundation | Audit, tooling (vitest), env validation, docs, CI | **Done** (npm, not pnpm; no Playwright/k6/Sentry) |
| 1 Security & tenancy | Orgs, memberships, roles, invitations, audit log, headers, sign-in throttling, Supabase RLS SQL | **Partial** — app-layer tenancy done; RLS SQL authored + tested only in a scratch DB; no MFA/Upstash/Turnstile/Supabase Auth |
| 2 Brand & UI | Logo, tokens (light/dark), app shell, landing, auth screens, onboarding | **Done** for implemented routes; i18n (next-intl) **not done** |
| 3 Sales & invoicing | GST engine, invoices, payments tracking, gapless numbers | **Partial** — no quotes, orders, credit notes, recurring, PDF, Razorpay |
| 4 CRM | Leads, contacts, pipeline, tasks, scoring | **Partial** — no companies, custom stages/fields, forms, CSV import, sequences |
| 5 Inventory | Items, ledger, valuation, reorder, adjustments | **Partial** — no suppliers/purchases/locations/transfers/barcode |
| 6 Communication | WhatsApp, Email, inbox, consent | **Not started** |
| 7 JAI | Parser, classifier, entities, insights, composer, learning, evaluation, UI | **Done for core** (23 intents classified; 12 executable; no scheduled weight tuning) |
| 8 Automation & analytics | Jobs, rules, rollups, reports | **Partial** — reports (sales, receivables, GST, valuation, CSV export); no jobs/cron/rollups |
| 9 Subscriptions & internal admin | Billing, admin console | **Not started** (plan limits enforced; no billing) |
| 10 Hardening | E2E, k6, accessibility audit, backups | **Partial** — unit + integration + RLS scratch tests; no Playwright/k6 |

Next recommended order: (1) Supabase adapter + Supabase Auth + MFA, (2) jobs table + cron + Razorpay webhooks, (3) quotes/credit notes/PDF, (4) Resend + WhatsApp + consent/suppression, (5) next-intl, (6) Playwright + k6.
