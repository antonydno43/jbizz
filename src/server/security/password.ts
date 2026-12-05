import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const COMMON = new Set(["password123", "1234567890", "qwerty12345", "welcome123", "letmein1234", "admin12345", "password1234"]);

/** Returns an error message or null when the password satisfies the policy. */
export function validatePasswordPolicy(password: string, email?: string): string | null {
  if (password.length < 10) return "Use at least 10 characters.";
  if (password.length > 128) return "Use at most 128 characters.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return "Include upper-case, lower-case and a number.";
  }
  if (COMMON.has(password.toLowerCase())) return "That password is too common.";
  if (email && password.toLowerCase().includes(email.split("@")[0].toLowerCase()) && email.split("@")[0].length > 3) {
    return "Do not include your email name in the password.";
  }
  return null;
}

const N = 16384;
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, { N });
  return `scrypt$${N}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, n, saltB64, hashB64] = stored.split("$");
  if (scheme !== "scrypt") return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = scryptSync(password, Buffer.from(saltB64, "base64"), expected.length, { N: Number(n) });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** A fixed hash used to equalise timing when the account does not exist. */
export const DUMMY_HASH = hashPassword("jbizz-dummy-password-for-timing");

/**
 * Breached-password check using the HIBP k-anonymity range API: only the first 5 hex chars of the
 * SHA-1 hash leave the server. Fails open (returns false) if the service is unreachable.
 */
export async function isPasswordBreached(password: string): Promise<boolean> {
  try {
    const sha1 = createHash("sha1").update(password).digest("hex").toUpperCase();
    const prefix = sha1.slice(0, 5);
    const suffix = sha1.slice(5);
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return false;
    const body = await res.text();
    return body.split("\n").some((line) => {
      const [h, count] = line.trim().split(":");
      return h === suffix && Number(count) > 0;
    });
  } catch {
    return false;
  }
}
