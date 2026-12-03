import { describe, expect, it } from "vitest";
import { parseEther } from "viem";
import {
  formatPercent,
  fundingPercent,
  ownershipPercent,
  parseAmountInput,
  progressBps,
  remainingAmount,
  sanitizeAmountKeystrokes,
  shareWad,
  validateContribution,
} from "@/lib/pools/math";

describe("funding percentage (bigint)", () => {
  it("is 0 with no contributions — never invented", () => {
    expect(fundingPercent(0n, parseEther("100"))).toBe("0");
    expect(progressBps(0n, parseEther("100"))).toBe(0);
  });

  it("computes totalContributed * 100 / poolTarget without float drift", () => {
    expect(fundingPercent(parseEther("64.7"), parseEther("100"))).toBe("64.7");
    expect(fundingPercent(parseEther("1"), parseEther("3"))).toBe("33.3");
    expect(fundingPercent(parseEther("100"), parseEther("100"))).toBe("100.0");
  });

  it("floors and flags tiny non-zero values", () => {
    expect(formatPercent(1n, parseEther("100"))).toBe("<0.1");
    expect(formatPercent(1n, 3n, 0)).toBe("33");
  });

  it("clamps the progress bar at 100%", () => {
    expect(progressBps(parseEther("150"), parseEther("100"))).toBe(10_000);
    expect(progressBps(parseEther("25"), parseEther("100"))).toBe(2_500);
  });

  it("handles a zero target", () => {
    expect(fundingPercent(5n, 0n)).toBe("0");
    expect(progressBps(5n, 0n)).toBe(0);
  });

  it("works with uint256-scale values", () => {
    const max = 2n ** 255n;
    expect(fundingPercent(max / 2n, max)).toBe("50.0");
  });
});

describe("ownership / pool share", () => {
  it("is contribution / total", () => {
    expect(ownershipPercent(parseEther("12.5"), parseEther("50"))).toBe("25.00");
    expect(shareWad(parseEther("1"), parseEther("4"))).toBe(parseEther("0.25"));
  });
  it("is zero for an empty pool", () => {
    expect(shareWad(parseEther("1"), 0n)).toBe(0n);
    expect(ownershipPercent(0n, parseEther("10"))).toBe("0");
  });
  it("remaining never goes negative", () => {
    expect(remainingAmount(10n, 15n)).toBe(0n);
    expect(remainingAmount(10n, 4n)).toBe(6n);
  });
});

describe("amount parsing", () => {
  it("parses decimal HYPE into wei exactly", () => {
    expect(parseAmountInput("0.1", 18)).toEqual({ ok: true, value: 100000000000000000n });
    expect(parseAmountInput("1,000.25", 18)).toEqual({ ok: true, value: parseEther("1000.25") });
    expect(parseAmountInput(".5", 18)).toEqual({ ok: true, value: parseEther("0.5") });
  });
  it("avoids floating point (0.1 + 0.2 class bugs)", () => {
    const a = parseAmountInput("0.1", 18);
    const b = parseAmountInput("0.2", 18);
    if (!a.ok || !b.ok) throw new Error("parse failed");
    expect(a.value + b.value).toBe(parseEther("0.3"));
  });
  it("rejects bad input", () => {
    expect(parseAmountInput("", 18).ok).toBe(false);
    expect(parseAmountInput("abc", 18).ok).toBe(false);
    expect(parseAmountInput("1.2.3", 18).ok).toBe(false);
    expect(parseAmountInput("0", 18).ok).toBe(false);
    expect(parseAmountInput("-1", 18).ok).toBe(false);
    expect(parseAmountInput("1.0000000000000000001", 18)).toEqual({
      ok: false,
      error: "Use at most 18 decimal places.",
    });
  });
  it("sanitises keystrokes", () => {
    expect(sanitizeAmountKeystrokes("1a2.3.4", 18)).toBe("12.34");
    expect(sanitizeAmountKeystrokes("0.1234567", 4)).toBe("0.1234");
  });
});

describe("contribution validation mirrors the contract", () => {
  const base = {
    minimum: parseEther("0.1"),
    walletCap: parseEther("40"),
    walletContributed: 0n,
    remaining: parseEther("100"),
  };
  it("accepts a valid amount", () => {
    expect(validateContribution({ ...base, amount: parseEther("1") })).toBeNull();
  });
  it("enforces the minimum", () => {
    expect(validateContribution({ ...base, amount: parseEther("0.05") })).toBe("Contribution is below the minimum.");
  });
  it("allows a final fill below the minimum", () => {
    expect(validateContribution({ ...base, remaining: parseEther("0.05"), amount: parseEther("0.05") })).toBeNull();
  });
  it("enforces the pool cap", () => {
    expect(validateContribution({ ...base, amount: parseEther("101") })).toBe("Pool cap would be exceeded.");
  });
  it("enforces the per-wallet cap", () => {
    expect(validateContribution({ ...base, walletContributed: parseEther("39.5"), amount: parseEther("1") })).toBe(
      "This would exceed the per-wallet limit.",
    );
  });
  it("checks balance when known", () => {
    expect(validateContribution({ ...base, amount: parseEther("2"), balance: parseEther("1") })).toBe(
      "Insufficient HYPE balance.",
    );
  });
  it("reports a full pool", () => {
    expect(validateContribution({ ...base, remaining: 0n, amount: parseEther("1") })).toBe("This pool is fully committed.");
  });
});
