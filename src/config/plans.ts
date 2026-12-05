/**
 * Initial plan catalogue. Prices/limits are configuration, not permanent constants
 * (a database-backed plans table is described in docs/DECISIONS.md and the Supabase migration).
 */
export type PlanId = "free" | "starter" | "growth" | "pro";
export type Plan = {
  id: PlanId;
  name: string;
  priceMinorMonthly: number;
  users: number | null;
  invoicesPerMonth: number | null;
  contacts: number | null;
  advancedAutomation: boolean;
};

export const PLANS: Record<PlanId, Plan> = {
  free: { id: "free", name: "Free", priceMinorMonthly: 0, users: 1, invoicesPerMonth: 20, contacts: 50, advancedAutomation: false },
  starter: { id: "starter", name: "Starter", priceMinorMonthly: 49900, users: 3, invoicesPerMonth: 200, contacts: 1000, advancedAutomation: false },
  growth: { id: "growth", name: "Growth", priceMinorMonthly: 99900, users: 10, invoicesPerMonth: 1000, contacts: 10000, advancedAutomation: true },
  pro: { id: "pro", name: "Pro", priceMinorMonthly: 199900, users: 25, invoicesPerMonth: null, contacts: null, advancedAutomation: true },
};

export function getPlan(id: string): Plan {
  return PLANS[(id as PlanId) in PLANS ? (id as PlanId) : "free"];
}
