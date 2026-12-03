import { describe, expect, it } from "vitest";
import { UserRejectedRequestError, getAddress } from "viem";
import { genesisCatalog } from "@/content/genesis";
import { checkEligibility, DISABLED_ELIGIBILITY, parseEligibilityConfig } from "@/lib/eligibility";
import { dedupeEvents, eventIdentity, netPositions, toActivities, toActivity, toIndexedEvent } from "@/lib/indexer/decode";
import { toPublicPool } from "@/lib/pools/redact";
import type { PoolRecord } from "@/lib/pools/types";
import { humanizeWalletError } from "@/lib/wallet/errors";

const wallet = getAddress("0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266");

describe("locked drop redaction", () => {
  const base = genesisCatalog.find((p) => p.slug === "hermes-birkin-25")!;
  const withSecrets: PoolRecord = {
    ...base,
    contractAddress: "0x1111111111111111111111111111111111111111",
    targetAmount: "1000",
    minimumContribution: "1",
    documents: [
      { id: "doc_1", poolId: base.id, documentType: "authentication", title: "Report", url: "https://x", visibility: "public", createdAt: "" },
    ],
  };

  it("hides target, minimum, contract, documents and thesis while locked", () => {
    const p = toPublicPool(withSecrets, new Date("2026-12-03"));
    expect(p.locked).toBe(true);
    expect(p.targetAmount).toBeUndefined();
    expect(p.minimumContribution).toBeUndefined();
    expect(p.contractAddress).toBeUndefined();
    expect(p.documents).toEqual([]);
    expect(p.asset.description).toBe("");
    expect(p.asset.brand).toBe("Hermès");
    expect("published" in p).toBe(false);
  });

  it("reveals automatically after unlockAt", () => {
    const p = toPublicPool({ ...withSecrets, unlockAt: "2026-12-01T00:00:00Z" }, new Date("2026-12-03"));
    expect(p.locked).toBe(false);
    expect(p.targetAmount).toBe("1000");
    expect(p.documents).toHaveLength(1);
  });

  it("strips URLs from restricted documents", () => {
    const p = toPublicPool(
      {
        ...withSecrets,
        editorialStatus: "UPCOMING",
        documents: [{ ...withSecrets.documents[0], visibility: "restricted", documentHash: "0x" + "a".repeat(64) }],
      },
      new Date(),
    );
    expect(p.documents[0].url).toBeUndefined();
    expect(p.documents[0].documentHash).toBeUndefined();
  });
});

describe("genesis catalog", () => {
  it("contains no financial figures", () => {
    for (const p of genesisCatalog) {
      expect(p.targetAmount).toBeUndefined();
      expect(p.minimumContribution).toBeUndefined();
      expect(p.contractAddress).toBeUndefined();
      expect(p.chainId).toBe(99901);
      expect(p.contributionAsset.symbol).toBe("HYPE");
    }
  });
});

describe("eligibility", () => {
  it("is disabled by default", () => {
    expect(checkEligibility(DISABLED_ELIGIBILITY, { wallet, poolId: "pool_x" })).toEqual({ eligible: true, reasons: [] });
    expect(parseEligibilityConfig(undefined).enabled).toBe(false);
  });
  it("enforces allowlists and regions when enabled", () => {
    const cfg = parseEligibilityConfig(JSON.stringify({ enabled: true, restrictedCountries: ["US"], allowlistedWallets: [wallet] }));
    expect(checkEligibility(cfg, { wallet, poolId: "p", country: "FR" }).eligible).toBe(true);
    expect(checkEligibility(cfg, { wallet, poolId: "p", country: "us" }).eligible).toBe(false);
    expect(checkEligibility(cfg, { wallet: getAddress("0x000000000000000000000000000000000000dEaD"), poolId: "p" }).eligible).toBe(false);
  });
  it("fails closed on invalid config", () => {
    const cfg = parseEligibilityConfig("{not json");
    expect(checkEligibility(cfg, { wallet, poolId: "p" }).eligible).toBe(false);
  });
});

describe("indexer decoding", () => {
  const log = {
    address: "0xa16e02e87b7454126e5e10d957a927a7f5b5d2be",
    blockNumber: 12n,
    transactionHash: "0x" + "AB".repeat(32),
    logIndex: 3,
    eventName: "Contribution",
    args: { contributor: wallet.toLowerCase(), amount: 5n },
  } as unknown as Parameters<typeof toIndexedEvent>[0];

  it("normalises logs with a stable identity", () => {
    const e = toIndexedEvent(log, 99901, 1_700_000_000n)!;
    expect(e).toMatchObject({ chainId: 99901, blockNumber: "12", logIndex: 3, eventName: "Contribution", amount: "5" });
    expect(e.contributor).toBe(wallet);
    expect(e.txHash).toBe("0x" + "ab".repeat(32));
    expect(eventIdentity(e)).toBe(`99901:0xa16e02e87b7454126e5e10d957a927a7f5b5d2be:${e.txHash}:3`);
    expect(toActivity(e, "pool_x")).toMatchObject({ eventType: "contribution", walletAddress: wallet, logIndex: 3 });
  });

  it("never double-counts the same log", () => {
    const e = toIndexedEvent(log, 99901)!;
    expect(dedupeEvents([e, { ...e }, { ...e, logIndex: 4 }])).toHaveLength(2);
  });

  it("ignores unknown events", () => {
    expect(toIndexedEvent({ ...log, eventName: "RoleGranted" } as typeof log, 99901)).toBeNull();
  });
});

describe("wallet errors are human readable", () => {
  it("maps rejections", () => {
    expect(humanizeWalletError(new UserRejectedRequestError(new Error("x")))).toBe("Request was rejected in your wallet.");
    expect(humanizeWalletError(new Error("User denied transaction signature"))).toBe("Request was rejected in your wallet.");
  });
  it("never leaks raw RPC errors", () => {
    expect(humanizeWalletError(new Error("execution reverted: 0x1234 at eth_call ..."))).toBe("Transaction failed.");
  });
});

describe("migration & shield events", () => {
  const from = getAddress("0x70997970c51812dc3a010c7d01b50e0d17dc79c8");
  const base = {
    address: "0xa16e02e87b7454126e5e10d957a927a7f5b5d2be",
    blockNumber: 20n,
    transactionHash: "0x" + "cd".repeat(32),
    logIndex: 1,
  };
  const migrated = toIndexedEvent(
    { ...base, eventName: "PositionMigrated", args: { from, to: wallet, amount: 7n, shielded: true } } as unknown as Parameters<
      typeof toIndexedEvent
    >[0],
    99901,
  )!;

  it("decodes PositionMigrated with both parties", () => {
    expect(migrated).toMatchObject({ eventName: "PositionMigrated", contributor: from, counterparty: wallet, amount: "7" });
  });

  it("writes activity for both sender and recipient", () => {
    const rows = toActivities(migrated, "pool_x");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ walletAddress: from, direction: "out", eventType: "position_migrated" });
    expect(rows[1]).toMatchObject({ walletAddress: wallet, direction: "in", counterparty: from });
  });

  it("nets positions across contributions, refunds and migrations", () => {
    const contribution = toIndexedEvent(
      { ...base, logIndex: 0, eventName: "Contribution", args: { contributor: from, amount: 10n } } as unknown as Parameters<
        typeof toIndexedEvent
      >[0],
      99901,
    )!;
    const net = netPositions([contribution, migrated]);
    expect(net.get(from)).toBe(3n);
    expect(net.get(wallet)).toBe(7n);
  });

  it("decodes QuantumKeyRegistered as a shield activity", () => {
    const e = toIndexedEvent(
      { ...base, eventName: "QuantumKeyRegistered", args: { account: from, commitment: "0x" + "11".repeat(32) } } as unknown as Parameters<
        typeof toIndexedEvent
      >[0],
      99901,
    )!;
    expect(toActivity(e, "p")).toMatchObject({ eventType: "quantum_shield_enabled", walletAddress: from });
  });
});
