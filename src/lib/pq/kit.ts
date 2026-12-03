import { bytesToHex, isHex, keccak256, type Hex } from "viem";

/**
 * Recovery kit: a 32-byte CSPRNG seed in a human-transcribable, checksummed form.
 *   OQS1-xxxx-xxxx-…-cccccccc  (16 groups of seed hex + 8-char checksum)
 * One kit derives every Quantum Shield key book, for every pool and every epoch.
 */
const KIT_PREFIX = "OQS1";

export function generateSeed(): Hex {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function checksum(seed: Hex): string {
  return keccak256(seed).slice(2, 10);
}

export function encodeKit(seed: Hex): string {
  const hex = seed.slice(2).toLowerCase();
  const groups = hex.match(/.{4}/g) ?? [];
  return `${KIT_PREFIX}-${groups.join("-")}-${checksum(seed)}`;
}

export type KitParseResult = { ok: true; seed: Hex } | { ok: false; error: string };

export function parseKit(input: string): KitParseResult {
  const cleaned = input.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned.startsWith(`${KIT_PREFIX}-`)) return { ok: false, error: "A recovery kit starts with OQS1-." };
  const body = cleaned.slice(KIT_PREFIX.length + 1).replace(/-/g, "").toLowerCase();
  if (!/^[0-9a-f]{72}$/.test(body)) return { ok: false, error: "The recovery kit is incomplete or contains invalid characters." };
  const seed = `0x${body.slice(0, 64)}` as Hex;
  if (!isHex(seed) || checksum(seed) !== body.slice(64)) {
    return { ok: false, error: "Checksum mismatch — check the kit for typos." };
  }
  return { ok: true, seed };
}
