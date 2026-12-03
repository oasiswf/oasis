import { describe, expect, it } from "vitest";
import { parseEther } from "viem";
import { formatHype, formatTokenAmount, formatUsdEstimate, shortenAddress } from "@/lib/formatters";

describe("shortenAddress", () => {
  it("checksums and shortens", () => {
    expect(shortenAddress("0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266")).toBe("0xf39F...2266");
    expect(shortenAddress("0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266", 6)).toBe("0xf39Fd6...b92266");
  });
  it("handles empty values", () => {
    expect(shortenAddress(undefined)).toBe("");
    expect(shortenAddress(null)).toBe("");
  });
});

describe("formatTokenAmount", () => {
  it("formats with grouping and trimmed zeros", () => {
    expect(formatTokenAmount(parseEther("1234.5"))).toBe("1,234.5");
    expect(formatTokenAmount(parseEther("100"))).toBe("100");
  });
  it("truncates instead of rounding up holdings", () => {
    expect(formatTokenAmount(parseEther("0.99999"), 18, { maxFractionDigits: 2 })).toBe("0.99");
  });
  it("shows dust explicitly", () => {
    expect(formatTokenAmount(1n, 18, { maxFractionDigits: 4 })).toBe("<0.0001");
  });
  it("handles missing values", () => {
    expect(formatTokenAmount(undefined)).toBe("—");
    expect(formatHype(null)).toBe("—");
    expect(formatHype(parseEther("2"))).toBe("2 HYPE");
  });
});

describe("formatUsdEstimate", () => {
  it("returns null without a valid price (never invents one)", () => {
    expect(formatUsdEstimate(parseEther("1"), 18, 0)).toBeNull();
    expect(formatUsdEstimate(parseEther("1"), 18, Number.NaN)).toBeNull();
  });
  it("estimates from a supplied price", () => {
    expect(formatUsdEstimate(parseEther("2.5"), 18, 40)).toBe("$100.00");
  });
});
