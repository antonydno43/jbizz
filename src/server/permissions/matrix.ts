/**
 * Central permission matrix. The database policy model in supabase/migrations mirrors this
 * (read = any member, write = role-gated). Roles always come from the server-side membership row.
 */
export const ROLES = ["owner", "admin", "accountant", "sales", "staff", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "dashboard.read",
  "crm.read",
  "crm.write",
  "sales.read",
  "sales.write",
  "payments.write",
  "expenses.write",
  "expenses.approve",
  "inventory.read",
  "inventory.write",
  "reports.read",
  "team.read",
  "team.manage",
  "audit.read",
  "settings.manage",
  "jai.use",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ALL: readonly Permission[] = PERMISSIONS;
const READ: readonly Permission[] = ["dashboard.read", "crm.read", "sales.read", "inventory.read", "reports.read", "jai.use"];

export const MATRIX: Record<Role, readonly Permission[]> = {
  owner: ALL,
  admin: ALL,
  accountant: [...READ, "sales.write", "payments.write", "expenses.write", "expenses.approve", "audit.read"],
  sales: [...READ, "crm.write", "sales.write"],
  staff: [...READ, "crm.write", "inventory.write", "expenses.write"],
  viewer: READ.filter((p) => p !== "jai.use"),
};

export function can(role: Role, permission: Permission): boolean {
  return MATRIX[role].includes(permission);
}

/** Roles an actor may assign. Only owners create other owners; nobody can change their own role. */
export function assignableRoles(actor: Role): readonly Role[] {
  if (actor === "owner") return ROLES;
  if (actor === "admin") return ROLES.filter((r) => r !== "owner");
  return [];
}

export function canManageMember(actor: Role, target: Role, newRole: Role): boolean {
  const assignable = assignableRoles(actor);
  return assignable.includes(newRole) && assignable.includes(target);
}
