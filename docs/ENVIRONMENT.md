# Environment variables

See `.env.example` for the complete list (names only). Validation lives in `src/config/env.ts` (zod). Only `NEXT_PUBLIC_*` reach the browser.

| Variable | Required now | Used by |
|---|---|---|
| `DATABASE_URL` | **Yes** | Drizzle/pg client (use a pooled URL on Vercel) |
| `NEXT_PUBLIC_APP_URL` | Recommended | metadata, sitemap, robots, Secure-cookie detection |
| `CRON_SECRET` | Not yet (no cron routes) | protected cron endpoints (planned) |
| Razorpay / Resend / WhatsApp / Upstash / Turnstile / Supabase / encryption keys | No | adapters are planned; Settings → Integrations shows "Integration requires configuration" when missing |

JAI requires **no** AI credentials. Never commit `.env*` (ignored). Use separate credentials per environment (dev / preview / production); never use production credentials in CI.
