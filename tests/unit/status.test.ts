import { describe, expect, it } from "vitest";
import { parseEther } from "viem";
import { derivePoolStatus, isLockedAt, type OnchainPoolSnapshot } from "@/lib/pools/status";

const now = new Date("2026-12-03T12:00:00Z");
const contract = "0x1111111111111111111111111111111111111111";

function snap(partial: Partial<OnchainPoolSnapshot>): OnchainPoolSnapshot {
  return {
    state: "Active",
    phase: "Live",
    paused: false,
    contributionToken: "0x0000000000000000000000000000000000000000",
    poolTarget: parseEther("100"),
    minContribution: parseEther("0.1"),
    maxContribution: 0n,
    totalContributed: 0n,
    totalRefunded: 0n,
    finalizedTotal: 0n,
    contributorCount: 0n,
    startTime: 0n,
    endTime: 0n,
    settlementDeadline: 0n,
    ...partial,
  };
}

describe("locked drops", () => {
  it("stay locked until unlockAt", () => {
    expect(isLockedAt({ editorialStatus: "UPCOMING", unlockAt: "2026-12-04T00:00:00Z" }, now)).toBe(true);
    expect(isLockedAt({ editorialStatus: "LOCKED", unlockAt: "2026-12-01T00:00:00Z" }, now)).toBe(false);
    expect(isLockedAt({ editorialStatus: "LOCKED" }, now)).toBe(true);
  });
  it("lock overrides chain state", () => {
    const d = derivePoolStatus({ editorialStatus: "LOCKED", contractAddress: contract }, snap({}), { now });
    expect(d.status).toBe("LOCKED");
    expect(d.acceptsContributions).toBe(false);
  });
});

describe("chain state is authoritative", () => {
  it("live contract → LIVE", () => {
    const d = derivePoolStatus({ editorialStatus: "UPCOMING", contractAddress: contract }, snap({ phase: "Live" }), { now });
    expect(d).toMatchObject({ status: "LIVE", source: "chain", acceptsContributions: true });
  });
  it("paused contract is live but not accepting", () => {
    const d = derivePoolStatus({ editorialStatus: "LIVE", contractAddress: contract }, snap({ paused: true }), { now });
    expect(d.status).toBe("LIVE");
    expect(d.acceptsContributions).toBe(false);
  });
  it("admin cannot make a funded contract look live", () => {
    const d = derivePoolStatus({ editorialStatus: "LIVE", contractAddress: contract }, snap({ phase: "Funded" }), { now });
    expect(d.status).toBe("FUNDED");
  });
  it("finalized maps to post-finalization editorial stages only", () => {
    const fin = snap({ state: "Finalized", phase: "Finalized" });
    expect(derivePoolStatus({ editorialStatus: "ACTIVE", contractAddress: contract }, fin, { now }).status).toBe("ACTIVE");
    expect(derivePoolStatus({ editorialStatus: "LIVE", contractAddress: contract }, fin, { now }).status).toBe("SETTLING");
  });
  it("cancelled and expired are refundable", () => {
    expect(
      derivePoolStatus({ editorialStatus: "LIVE", contractAddress: contract }, snap({ state: "Cancelled", phase: "Cancelled" }), { now }),
    ).toMatchObject({ status: "CANCELLED", refundable: true });
    expect(derivePoolStatus({ editorialStatus: "LIVE", contractAddress: contract }, snap({ phase: "Expired" }), { now })).toMatchObject({
      status: "EXPIRED",
      refundable: true,
    });
  });
});

describe("without a contract", () => {
  it("never appears live", () => {
    const d = derivePoolStatus({ editorialStatus: "LIVE" }, undefined, { now });
    expect(d.status).toBe("UPCOMING");
    expect(d.acceptsContributions).toBe(false);
    expect(d.note).toMatch(/not been published/);
  });
  it("loading state while contract reads are in flight", () => {
    expect(derivePoolStatus({ editorialStatus: "LIVE", contractAddress: contract }, undefined, { now, loading: true }).source).toBe(
      "loading",
    );
  });
});
