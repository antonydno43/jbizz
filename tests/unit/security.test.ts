import { describe, expect, it } from "vitest";
import { hashPassword, validatePasswordPolicy, verifyPassword } from "@/server/security/password";
import { assignableRoles, can, canManageMember, MATRIX, ROLES } from "@/server/permissions/matrix";

describe("password security", () => {
  it("enforces the password policy", () => {
    expect(validatePasswordPolicy("short1A")).not.toBeNull();
    expect(validatePasswordPolicy("alllowercase123")).not.toBeNull();
    expect(validatePasswordPolicy("Str0ngPassphrase!")).toBeNull();
    expect(validatePasswordPolicy("Jbizzuser2024xx", "jbizzuser@example.com")).not.toBeNull();
  });
  it("hashes with scrypt and verifies in constant time", () => {
    const h = hashPassword("Str0ngPassphrase!");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(h).not.toContain("Str0ngPassphrase");
    expect(verifyPassword("Str0ngPassphrase!", h)).toBe(true);
    expect(verifyPassword("wrong", h)).toBe(false);
    expect(hashPassword("Str0ngPassphrase!")).not.toBe(h);
  });
});

describe("permission matrix", () => {
  it("viewer is read-only and cannot use JAI actions", () => {
    for (const p of MATRIX.viewer) expect(p.endsWith(".write") || p.endsWith(".manage")).toBe(false);
    expect(can("viewer", "sales.write")).toBe(false);
    expect(can("viewer", "jai.use")).toBe(false);
  });
  it("only owners/admins manage the team; only owners create owners", () => {
    expect(can("staff", "team.manage")).toBe(false);
    expect(can("accountant", "team.manage")).toBe(false);
    expect(assignableRoles("admin")).not.toContain("owner");
    expect(assignableRoles("sales")).toHaveLength(0);
    expect(canManageMember("admin", "owner", "viewer")).toBe(false);
    expect(canManageMember("admin", "staff", "owner")).toBe(false);
    expect(canManageMember("owner", "staff", "admin")).toBe(true);
  });
  it("accountants can handle money but not CRM-only roles", () => {
    expect(can("accountant", "payments.write")).toBe(true);
    expect(can("sales", "payments.write")).toBe(false);
    expect(ROLES).toHaveLength(6);
  });
});
