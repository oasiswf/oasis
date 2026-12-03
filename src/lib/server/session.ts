import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getAddress, isAddress, type Address } from "viem";
import { serverEnv, isAdminWallet } from "@/lib/server/env";

/**
 * Stateless, HMAC-signed wallet sessions established with Sign-In With Ethereum (EIP-4361).
 * The cookie is httpOnly, SameSite=Lax and Secure in production. It proves wallet control only;
 * it never grants the ability to move funds.
 */

export const SESSION_COOKIE = "oasis_session";
export const NONCE_COOKIE = "oasis_siwe_nonce";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const NONCE_TTL_SECONDS = 60 * 10;

export interface WalletSession {
  address: Address;
  issuedAt: number;
  expiresAt: number;
}

export class SessionsUnavailableError extends Error {
  constructor() {
    super("Wallet sessions are not configured (SESSION_SECRET).");
  }
}

function secret(): string {
  if (!serverEnv.sessionSecret) throw new SessionsUnavailableError();
  return serverEnv.sessionSecret;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function seal(data: object): string {
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function unseal<T>(token: string | undefined): T | null {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

const cookieBase = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: serverEnv.isProduction,
  path: "/",
};

/** Alphanumeric nonce (EIP-4361 requires >= 8 alphanumeric characters). */
export async function issueNonce(): Promise<string> {
  const nonce = randomBytes(16).toString("hex");
  const jar = await cookies();
  jar.set(NONCE_COOKIE, seal({ nonce, exp: Math.floor(Date.now() / 1000) + NONCE_TTL_SECONDS }), {
    ...cookieBase,
    maxAge: NONCE_TTL_SECONDS,
  });
  return nonce;
}

/** Returns the pending nonce and clears it (single use). */
export async function consumeNonce(): Promise<string | null> {
  const jar = await cookies();
  const data = unseal<{ nonce: string; exp: number }>(jar.get(NONCE_COOKIE)?.value);
  jar.delete(NONCE_COOKIE);
  if (!data || data.exp < Math.floor(Date.now() / 1000)) return null;
  return data.nonce;
}

export async function createSession(address: Address): Promise<WalletSession> {
  const now = Math.floor(Date.now() / 1000);
  const session: WalletSession = { address: getAddress(address), issuedAt: now, expiresAt: now + SESSION_TTL_SECONDS };
  const jar = await cookies();
  jar.set(SESSION_COOKIE, seal(session), { ...cookieBase, maxAge: SESSION_TTL_SECONDS });
  return session;
}

export async function getSession(): Promise<WalletSession | null> {
  if (!serverEnv.sessionSecret) return null;
  const jar = await cookies();
  const session = unseal<WalletSession>(jar.get(SESSION_COOKIE)?.value);
  if (!session || !isAddress(session.address)) return null;
  if (session.expiresAt < Math.floor(Date.now() / 1000)) return null;
  return { ...session, address: getAddress(session.address) };
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

/** Session for the wallet that is asking, or null if it belongs to a different wallet. */
export async function getSessionFor(address: string | null | undefined): Promise<WalletSession | null> {
  const session = await getSession();
  if (!session || !address || !isAddress(address)) return null;
  return session.address === getAddress(address) ? session : null;
}

export async function getAdminSession(): Promise<WalletSession | null> {
  const session = await getSession();
  return session && isAdminWallet(session.address) ? session : null;
}
