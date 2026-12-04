import crypto from "crypto";

/**
 * Password hash for seeded demo users, in the api-server's hardened format
 * (`scrypt$<salt>$<key>`, 64-byte key) so seeded logins verify without a
 * rehash. Kept inside scripts/src: importing api-server code breaks the
 * scripts build (rootDir is src).
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, salt, 64).toString("hex");

  return `scrypt$${salt}$${derivedKey}`;
}
