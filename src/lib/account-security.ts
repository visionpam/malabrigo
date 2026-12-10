import "server-only";
import { createHash, randomBytes, randomInt, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
export const createSecureToken = () => randomBytes(32).toString("base64url");
export const createInvitationCode = () => randomInt(0, 1_000_000).toString().padStart(6, "0");

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64) as Buffer;
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

export async function createInvitationCredentials() {
  const token = createSecureToken();
  const code = createInvitationCode();
  const now = Date.now();
  return {
    token,
    code,
    data: {
      tokenHash: tokenHash(token),
      codeHash: await hashPassword(code),
      codeExpiresAt: new Date(now + 30 * 60 * 1000),
      expiresAt: new Date(now + 24 * 60 * 60 * 1000),
    },
  };
}

export async function verifyPassword(password: string, stored: string) {
  const [algorithm, salt, expectedHex] = stored.split(":");
  if (algorithm !== "scrypt" || !salt || !expectedHex) return false;
  const actual = await scrypt(password, salt, 64) as Buffer;
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function validatePassword(password: string) {
  return password.length >= 10 && /[A-Za-z]/.test(password) && /\d/.test(password) && /[^A-Za-z0-9]/.test(password);
}
