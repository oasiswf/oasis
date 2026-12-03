import { bytesToHex, getAddress, hexToBytes, keccak256, type Address, type Hex } from "viem";

/**
 * Oasis Quantum Shield v2 — WOTS+ (w = 16) one-time signatures over keccak256, grouped into
 * Merkle "key books" of 2^height keys. Post-quantum: relies only on keccak256.
 *
 * Derivation from the recovery-kit seed (independent book per pool and per epoch):
 *   pubSeed            = keccak256(PUBSEED_TAG ‖ seed ‖ pool ‖ uint64 epoch)
 *   sk[leaf][c]        = keccak256(SK_TAG ‖ seed ‖ pool ‖ uint64 epoch ‖ uint32 leaf ‖ uint16 c)
 *   F(x)               = keccak256(pubSeed ‖ uint32 leaf ‖ uint16 c ‖ uint8 step ‖ x)
 *   pk[leaf][c]        = F^15(sk)          leaf = keccak256(0x00 ‖ pk[0..66])
 *   node               = keccak256(0x01 ‖ left ‖ right)
 *
 * MUST stay byte-identical to contracts/src/pq/WotsPlus.sol and contracts/test/helpers/WotsSigner.sol
 * (shared fixture tests enforce this). The seed never leaves the browser and must never be derived
 * from a wallet signature (a quantum attacker holding the ECDSA key could reproduce it).
 */

export const CHAINS = 67;
const MAX_STEP = 15;
export const DEFAULT_BOOK_HEIGHT = 6; // 64 one-time keys per book

const PUBSEED_TAG = hexToBytes(keccak256(new TextEncoder().encode("OASIS_WOTS_PUBSEED_V1")));
const SK_TAG = hexToBytes(keccak256(new TextEncoder().encode("OASIS_WOTS_SK_V1")));

export interface WotsProof {
  leafIndex: number;
  signature: Hex[]; // 67
  merklePath: Hex[]; // height
}

export interface KeyBook {
  pool: Address;
  epoch: bigint;
  height: number;
  pubSeed: Hex;
  leaves: Uint8Array[];
  root: Hex;
}

// ── byte helpers ─────────────────────────────────────────────────────────────

const h = (data: Uint8Array) => keccak256(data, "bytes");

function u64(n: bigint): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, n);
  return out;
}
function u32(n: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

// ── derivation ───────────────────────────────────────────────────────────────

export function pubSeedOf(seed: Hex, pool: Address, epoch: bigint): Hex {
  return bytesToHex(h(concat(PUBSEED_TAG, hexToBytes(seed), hexToBytes(getAddress(pool.toLowerCase())), u64(epoch))));
}

/** Reusable 71-byte step buffer: pubSeed ‖ leaf ‖ chain ‖ step ‖ x */
function stepper(pubSeed: Uint8Array, leaf: number) {
  const buf = new Uint8Array(71);
  buf.set(pubSeed, 0);
  buf.set(u32(leaf), 32);
  return (chain: number, x: Uint8Array, from: number, to: number) => {
    buf[36] = (chain >> 8) & 0xff;
    buf[37] = chain & 0xff;
    let v = x;
    for (let s = from; s < to; s++) {
      buf[38] = s;
      buf.set(v, 39);
      v = h(buf);
    }
    return v;
  };
}

function skPrefix(seed: Hex, pool: Address, epoch: bigint): Uint8Array {
  return concat(SK_TAG, hexToBytes(seed), hexToBytes(getAddress(pool.toLowerCase())), u64(epoch));
}

function secret(prefix: Uint8Array, leaf: number, chain: number): Uint8Array {
  return h(concat(prefix, u32(leaf), new Uint8Array([(chain >> 8) & 0xff, chain & 0xff])));
}

function leafHash(prefix: Uint8Array, pubSeed: Uint8Array, leaf: number): Uint8Array {
  const step = stepper(pubSeed, leaf);
  const packed = new Uint8Array(1 + CHAINS * 32);
  packed[0] = 0x00;
  for (let c = 0; c < CHAINS; c++) {
    packed.set(step(c, secret(prefix, leaf, c), 0, MAX_STEP), 1 + c * 32);
  }
  return h(packed);
}

function parent(left: Uint8Array, right: Uint8Array): Uint8Array {
  const buf = new Uint8Array(65);
  buf[0] = 0x01;
  buf.set(left, 1);
  buf.set(right, 33);
  return h(buf);
}

function rootOf(leaves: Uint8Array[]): Uint8Array {
  let level = leaves;
  while (level.length > 1) {
    const next: Uint8Array[] = [];
    for (let i = 0; i < level.length; i += 2) next.push(parent(level[i], level[i + 1]));
    level = next;
  }
  return level[0];
}

const yieldToBrowser = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * Derives a full key book. ~64 × 67 × 15 hashes for height 6; yields between leaves so the UI
 * stays responsive, reporting progress in [0, 1].
 */
export async function deriveKeyBook(
  seed: Hex,
  poolAddress: Address,
  epoch: bigint,
  height = DEFAULT_BOOK_HEIGHT,
  onProgress?: (fraction: number) => void,
): Promise<KeyBook> {
  const pool = getAddress(poolAddress.toLowerCase());
  const pubSeed = pubSeedOf(seed, pool, epoch);
  const ps = hexToBytes(pubSeed);
  const prefix = skPrefix(seed, pool, epoch);
  const n = 1 << height;
  const leaves: Uint8Array[] = [];
  for (let i = 0; i < n; i++) {
    leaves.push(leafHash(prefix, ps, i));
    if (i % 4 === 3) {
      onProgress?.((i + 1) / n);
      await yieldToBrowser();
    }
  }
  onProgress?.(1);
  return { pool, epoch, height, pubSeed, leaves, root: bytesToHex(rootOf(leaves)) };
}

/** Synchronous variant (tests / scripts). */
export function deriveKeyBookSync(seed: Hex, poolAddress: Address, epoch: bigint, height = DEFAULT_BOOK_HEIGHT): KeyBook {
  const pool = getAddress(poolAddress.toLowerCase());
  const pubSeed = pubSeedOf(seed, pool, epoch);
  const ps = hexToBytes(pubSeed);
  const prefix = skPrefix(seed, pool, epoch);
  const leaves = Array.from({ length: 1 << height }, (_, i) => leafHash(prefix, ps, i));
  return { pool, epoch, height, pubSeed, leaves, root: bytesToHex(rootOf(leaves)) };
}

/** 64 message digits (high nibble first) + 3 big-endian checksum digits. */
export function digitsOf(digest: Hex): number[] {
  const bytes = hexToBytes(digest);
  const d: number[] = [];
  let checksum = 0;
  for (const b of bytes) {
    d.push(b >> 4, b & 0x0f);
    checksum += MAX_STEP - (b >> 4) + (MAX_STEP - (b & 0x0f));
  }
  d.push((checksum >> 8) & 0x0f, (checksum >> 4) & 0x0f, checksum & 0x0f);
  return d;
}

/** Signs `digest` with leaf `leafIndex` of `book` (derived from the same seed). */
export function signWithBook(seed: Hex, book: KeyBook, leafIndex: number, digest: Hex): WotsProof {
  if (leafIndex < 0 || leafIndex >= book.leaves.length) throw new Error("Leaf index out of range");
  const prefix = skPrefix(seed, book.pool, book.epoch);
  const step = stepper(hexToBytes(book.pubSeed), leafIndex);
  const d = digitsOf(digest);
  const signature = d.map((digit, c) => bytesToHex(step(c, secret(prefix, leafIndex, c), 0, digit)));

  const merklePath: Hex[] = [];
  let level = book.leaves;
  let index = leafIndex;
  for (let lvl = 0; lvl < book.height; lvl++) {
    merklePath.push(bytesToHex(level[index ^ 1]));
    const next: Uint8Array[] = [];
    for (let i = 0; i < level.length; i += 2) next.push(parent(level[i], level[i + 1]));
    level = next;
    index >>= 1;
  }
  return { leafIndex, signature, merklePath };
}

/** Mirror of WotsPlus.computeRoot — checks a proof locally before sending a transaction. */
export function computeRoot(digest: Hex, pubSeed: Hex, height: number, proof: WotsProof): Hex | null {
  if (proof.merklePath.length !== height || proof.leafIndex >= 1 << height || proof.signature.length !== CHAINS) return null;
  const step = stepper(hexToBytes(pubSeed), proof.leafIndex);
  const d = digitsOf(digest);
  const packed = new Uint8Array(1 + CHAINS * 32);
  for (let c = 0; c < CHAINS; c++) {
    packed.set(step(c, hexToBytes(proof.signature[c]), d[c], MAX_STEP), 1 + c * 32);
  }
  let node = h(packed);
  for (let lvl = 0; lvl < height; lvl++) {
    const sibling = hexToBytes(proof.merklePath[lvl]);
    node = ((proof.leafIndex >> lvl) & 1) === 0 ? parent(node, sibling) : parent(sibling, node);
  }
  return bytesToHex(node);
}

/** Lowest unused leaf in a bitmap, or -1 if the book is exhausted. */
export function nextUnusedLeaf(bitmap: bigint, height: number): number {
  for (let i = 0; i < 1 << height; i++) if (((bitmap >> BigInt(i)) & 1n) === 0n) return i;
  return -1;
}

export function keysRemaining(bitmap: bigint, height: number): number {
  let used = 0;
  for (let i = 0; i < 1 << height; i++) if ((bitmap >> BigInt(i)) & 1n) used++;
  return (1 << height) - used;
}

/** Matches QuantumShield.QuantumAction */
export const QUANTUM_ACTION = { Refund: 0, Migrate: 1, VetoUnshield: 2, Rotate: 3 } as const;
