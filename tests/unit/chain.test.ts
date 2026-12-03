import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ELYSIUM_CHAIN_ID, ELYSIUM_CHAIN_ID_HEX, elysium, elysiumAddChainParameters, explorer, isElysium } from "@/lib/chains/elysium";

describe("Elysium chain configuration", () => {
  it("targets Kinetiq Elysium (99901 / 0x1863d / HYPE)", () => {
    expect(elysium.id).toBe(99901);
    expect(ELYSIUM_CHAIN_ID_HEX).toBe("0x1863d");
    expect(Number.parseInt(ELYSIUM_CHAIN_ID_HEX, 16)).toBe(ELYSIUM_CHAIN_ID);
    expect(elysium.nativeCurrency).toEqual({ name: "HYPE", symbol: "HYPE", decimals: 18 });
    expect(elysium.rpcUrls.default.http[0]).toBe("https://rpc.elysium.kinetiq.xyz");
    expect(elysium.blockExplorers?.default.url).toBe("https://elysium.kinetiq.xyz");
  });

  it("wallet_addEthereumChain params advertise the public RPC", () => {
    expect(elysiumAddChainParameters).toEqual({
      chainId: "0x1863d",
      chainName: "Elysium",
      nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
      rpcUrls: ["https://rpc.elysium.kinetiq.xyz"],
      blockExplorerUrls: ["https://elysium.kinetiq.xyz"],
    });
  });

  it("chain guard only accepts 99901", () => {
    expect(isElysium(99901)).toBe(true);
    for (const wrong of [1, 1338, 1339, 4663, 46630, 31337, undefined, null]) expect(isElysium(wrong as number)).toBe(false);
  });

  it("builds explorer links", () => {
    expect(explorer.address("0xabc")).toBe("https://elysium.kinetiq.xyz/address/0xabc");
    expect(explorer.tx("0xdef")).toBe("https://elysium.kinetiq.xyz/tx/0xdef");
  });
});

describe("repository hygiene", () => {
  const root = join(__dirname, "..", "..");
  const files: string[] = [];
  function walk(dir: string) {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|tsx|css|sql|json|sol|md)$/.test(name)) files.push(path);
    }
  }
  walk(join(root, "src"));
  walk(join(root, "supabase"));
  walk(join(root, "contracts", "src"));

  it("contains no Robinhood references or legacy Elysium chain config", () => {
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/robinhood/i);
      expect(text, file).not.toMatch(/rpc\.elysiumchain\.tech/);
      expect(text, file).not.toMatch(/\b4663(0)?\b/);
    }
  });

  it("never exposes secrets through NEXT_PUBLIC_", () => {
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/NEXT_PUBLIC_[A-Z_]*(PRIVATE_KEY|SERVICE_ROLE|SECRET)/);
    }
  });

  it("does not hardcode fabricated progress figures", () => {
    for (const file of files.filter((f) => f.endsWith(".tsx"))) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/64\.7|83%|\$19\.4K/);
    }
  });
});
