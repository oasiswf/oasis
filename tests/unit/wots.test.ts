import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { keccak256, toHex } from "viem";
import { encodeKit, generateSeed, parseKit } from "@/lib/pq/kit";
import { computeRoot, deriveKeyBookSync, digitsOf, keysRemaining, nextUnusedLeaf, signWithBook } from "@/lib/pq/wots";

// Same fixture the Solidity suite verifies (contracts/test/fixtures/wots.json).
const fixture = JSON.parse(readFileSync(join(__dirname, "..", "..", "contracts", "test", "fixtures", "wots.json"), "utf8"));
const SEED = keccak256(toHex("oasis-fixture-seed"));
const POOL = "0x00000000000000000000000000000000000000A1" as const;

describe("WOTS+ key books (Quantum Shield v2)", () => {
  const book = deriveKeyBookSync(SEED, POOL, 0n, 4);

  it("matches the shared cross-language fixture", () => {
    expect(fixture.seed).toBe(SEED);
    expect(book.pubSeed).toBe(fixture.pubSeed);
    expect(book.root).toBe(fixture.root);
  });

  it("signs and verifies, rejecting tampering", () => {
    const digest = keccak256(toHex("fixture-digest"));
    const proof = signWithBook(SEED, book, 5, digest);
    expect(proof.signature).toHaveLength(67);
    expect(proof.merklePath).toHaveLength(4);
    expect(proof.signature).toEqual(fixture.signature);
    expect(computeRoot(digest, book.pubSeed, 4, proof)).toBe(book.root);
    expect(computeRoot(keccak256(toHex("other")), book.pubSeed, 4, proof)).not.toBe(book.root);
    expect(computeRoot(digest, book.pubSeed, 4, { ...proof, leafIndex: 6 })).not.toBe(book.root);
    expect(computeRoot(digest, book.pubSeed, 4, { ...proof, merklePath: proof.merklePath.slice(1) })).toBeNull();
  });

  it("derives independent books per pool and epoch", () => {
    expect(deriveKeyBookSync(SEED, POOL, 1n, 4).root).not.toBe(book.root);
    expect(deriveKeyBookSync(SEED, "0x00000000000000000000000000000000000000b2", 0n, 4).root).not.toBe(book.root);
  });

  it("encodes 64 digits plus a 3-digit checksum", () => {
    const zero = digitsOf(`0x${"00".repeat(32)}`);
    expect(zero).toHaveLength(67);
    expect(zero.slice(64)).toEqual([3, 12, 0]); // 960 = 0x3c0
    const max = digitsOf(`0x${"ff".repeat(32)}`);
    expect(max.slice(64)).toEqual([0, 0, 0]);
  });

  it("tracks used leaves", () => {
    expect(nextUnusedLeaf(0n, 4)).toBe(0);
    expect(nextUnusedLeaf(0b1011n, 4)).toBe(2);
    expect(nextUnusedLeaf((1n << 16n) - 1n, 4)).toBe(-1);
    expect(keysRemaining(0b1011n, 4)).toBe(13);
  });
});

describe("recovery kit encoding", () => {
  it("round-trips a generated seed", () => {
    const seed = generateSeed();
    const kit = encodeKit(seed);
    expect(kit).toMatch(/^OQS1-([0-9a-f]{4}-){16}[0-9a-f]{8}$/);
    expect(parseKit(kit)).toEqual({ ok: true, seed });
    expect(parseKit(`  ${kit.toUpperCase().replace(/-/g, " - ")}  `)).toEqual({ ok: true, seed });
  });

  it("detects typos with the checksum", () => {
    const kit = encodeKit(SEED);
    const typo = kit.slice(0, 6) + (kit[6] === "a" ? "b" : "a") + kit.slice(7);
    expect(parseKit(typo)).toEqual({ ok: false, error: "Checksum mismatch — check the kit for typos." });
    expect(parseKit("hello").ok).toBe(false);
  });
});
