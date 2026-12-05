# Feature matrix (honest status)

| Area | Implemented & tested | Implemented, lightly tested | Not implemented |
|---|---|---|---|
| Tenancy / RBAC | org scoping, matrix, role-change rules (U, I) | org switcher, invitations (B) | RLS at runtime, SSO, MFA |
| Auth | scrypt, sessions, throttle, enumeration-safe errors | sign-up/in UI (B) | email verify, reset, Google, TOTP, device alerts |
| GST invoicing | CGST/SGST/IGST, discounts, round-off, reverse charge, GSTIN, FY numbering (U, I) | invoice UI (B) | quotes, credit notes, recurring, PDF, templates |
| Payments | partial/full, over-pay + duplicate guard, status machine (I) | — | Razorpay, links, webhooks, refunds, receipts |
| CRM | leads, scoring, stages, convert, dup detection, tasks (U, I) | pipeline (B) | companies, custom fields, forms, import, sequences |
| Inventory | ledger, WAC, no-negative locking, adjustments (U, I) | reorder, valuation (B) | suppliers, purchases, locations, transfers, barcode |
| Reports | sales, ageing, GST, valuation, CSV export | — | PDF, scheduled, custom, rollup tables |
| JAI | parse/classify/entities (en/hi/hinglish), plan/confirm/RBAC/replay-safety, insights, composer, feedback (U, I) | UI, voice (B) | scheduled learning, external model hook |
| Messaging, automation, jobs/cron | — | — | all |
| Billing / internal admin | plan-limit enforcement (code) | usage page | checkout, dunning, coupons, admin console |
| i18n | JAI languages | — | next-intl UI translations |
