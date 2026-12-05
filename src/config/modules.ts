import type { Permission } from "@/server/permissions/matrix";

/**
 * Internal module registry. New business modules register their navigation and required permission here;
 * the shell, mobile nav and JAI discover them without core rewrites.
 */
export type NavItem = { href: string; label: string; permission: Permission; exact?: boolean };
export type ModuleDef = { id: string; label: string; items: NavItem[] };

export const MODULES: ModuleDef[] = [
  { id: "overview", label: "Overview", items: [{ href: "/app", label: "Dashboard", permission: "dashboard.read", exact: true }] },
  {
    id: "jai",
    label: "JAI",
    items: [
      { href: "/app/jai", label: "Workspace", permission: "jai.use", exact: true },
      { href: "/app/jai/insights", label: "Insights", permission: "jai.use" },
      { href: "/app/jai/forecasts", label: "Forecasts", permission: "jai.use" },
      { href: "/app/jai/command-history", label: "Command history", permission: "jai.use" },
    ],
  },
  {
    id: "crm",
    label: "CRM",
    items: [
      { href: "/app/crm/leads", label: "Leads", permission: "crm.read" },
      { href: "/app/crm/pipeline", label: "Pipeline", permission: "crm.read" },
      { href: "/app/crm/contacts", label: "Contacts", permission: "crm.read" },
      { href: "/app/crm/tasks", label: "Tasks", permission: "crm.read" },
    ],
  },
  {
    id: "sales",
    label: "Sales & finance",
    items: [
      { href: "/app/sales/invoices", label: "Invoices", permission: "sales.read" },
      { href: "/app/sales/payments", label: "Payments", permission: "sales.read" },
      { href: "/app/sales/expenses", label: "Expenses", permission: "sales.read" },
      { href: "/app/sales/tax-summary", label: "GST summary", permission: "reports.read" },
    ],
  },
  {
    id: "inventory",
    label: "Inventory",
    items: [
      { href: "/app/inventory/items", label: "Items", permission: "inventory.read" },
      { href: "/app/inventory/stock-movements", label: "Stock ledger", permission: "inventory.read" },
      { href: "/app/inventory/reorder", label: "Reorder", permission: "inventory.read" },
      { href: "/app/inventory/valuation", label: "Valuation", permission: "inventory.read" },
    ],
  },
  {
    id: "reports",
    label: "Reports",
    items: [
      { href: "/app/reports", label: "Report centre", permission: "reports.read", exact: true },
      { href: "/app/reports/sales", label: "Sales", permission: "reports.read" },
      { href: "/app/reports/receivables", label: "Receivables ageing", permission: "reports.read" },
    ],
  },
  {
    id: "team",
    label: "Team",
    items: [
      { href: "/app/team/members", label: "Members", permission: "team.read" },
      { href: "/app/team/invitations", label: "Invitations", permission: "team.manage" },
      { href: "/app/team/audit-log", label: "Audit log", permission: "audit.read" },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    items: [
      { href: "/app/settings/organization", label: "Organization", permission: "dashboard.read" },
      { href: "/app/settings/integrations", label: "Integrations", permission: "dashboard.read" },
      { href: "/app/settings/usage", label: "Plan & usage", permission: "dashboard.read" },
      { href: "/app/settings/profile", label: "Profile & security", permission: "dashboard.read" },
    ],
  },
];
