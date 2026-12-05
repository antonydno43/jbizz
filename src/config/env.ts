import { z } from "zod";

/**
 * Environment validation (fail fast in production). Only NEXT_PUBLIC_* values may reach the browser.
 * Integration variables are optional here: each integration reports "Integration requires configuration"
 * when its credentials are missing instead of simulating success.
 */
const schema = z.object({
  DATABASE_URL: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  NEXT_PUBLIC_APP_NAME: z.string().optional(),
  CRON_SECRET: z.string().min(16).optional(),
  APP_ENCRYPTION_KEY: z.string().optional(),
  APP_ENCRYPTION_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  NEXT_PUBLIC_RAZORPAY_KEY_ID: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  WHATSAPP_SYSTEM_ACCESS_TOKEN: z.string().optional(),
  UPSTASH_REDIS_REST_URL: z.string().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;
export function getEnv(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid environment configuration: ${names}`);
  }
  cached = parsed.data;
  return cached;
}

export type IntegrationStatus = { key: string; label: string; configured: boolean; missing: string[] };

export function integrationStatuses(): IntegrationStatus[] {
  const e = process.env;
  const defs: { key: string; label: string; vars: string[] }[] = [
    { key: "razorpay", label: "Razorpay payments", vars: ["NEXT_PUBLIC_RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"] },
    { key: "resend", label: "Resend email", vars: ["RESEND_API_KEY", "RESEND_FROM_EMAIL"] },
    { key: "whatsapp", label: "WhatsApp Business Cloud API", vars: ["WHATSAPP_SYSTEM_ACCESS_TOKEN", "WHATSAPP_SYSTEM_PHONE_NUMBER_ID", "WHATSAPP_APP_SECRET"] },
    { key: "upstash", label: "Upstash Redis rate limiting", vars: ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"] },
    { key: "turnstile", label: "Cloudflare Turnstile", vars: ["NEXT_PUBLIC_TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"] },
    { key: "encryption", label: "Credential encryption (AES-256-GCM)", vars: ["APP_ENCRYPTION_KEY", "APP_ENCRYPTION_KEY_ID"] },
  ];
  return defs.map((d) => {
    const missing = d.vars.filter((v) => !e[v]);
    return { key: d.key, label: d.label, configured: missing.length === 0, missing };
  });
}
