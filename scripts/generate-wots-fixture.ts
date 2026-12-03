/**
 * Writes contracts/test/fixtures/wots.json: a key book and signature produced by the TypeScript
 * implementation, which the Solidity test suite must verify with the production WotsPlus library.
 *   pnpm exec tsx scripts/generate-wots-fixture.ts
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { keccak256, toHex } from "viem";
import { deriveKeyBookSync, signWithBook } from "../src/lib/pq/wots";

const seed = keccak256(toHex("oasis-fixture-seed"));
const pool = "0x00000000000000000000000000000000000000A1" as const;
const book = deriveKeyBookSync(seed, pool, 0n, 4);
const digest = keccak256(toHex("fixture-digest"));
const proof = signWithBook(seed, book, 5, digest);

const fixture = { seed, pool, epoch: 0, height: 4, pubSeed: book.pubSeed, root: book.root, digest, leafIndex: proof.leafIndex, signature: proof.signature, merklePath: proof.merklePath };
writeFileSync(join(process.cwd(), "contracts", "test", "fixtures", "wots.json"), JSON.stringify(fixture, null, 2));
console.log("Wrote contracts/test/fixtures/wots.json");
