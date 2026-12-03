import { defineChain, type Address, type Hash } from "viem";
import { ELYSIUM_DEFAULT_EXPLORER, ELYSIUM_DEFAULT_RPC, publicEnv } from "@/lib/env";

/**
 * Elysium — Kinetiq's EVM L2 (Arbitrum Orbit / Nitro) settling to HyperEVM.
 *
 *  Chain ID   99901 (0x1863d)
 *  Gas        HYPE (18 decimals)
 *  RPC        https://rpc.elysium.kinetiq.xyz (override with NEXT_PUBLIC_ELYSIUM_RPC_URL)
 *  Explorer   https://elysium.kinetiq.xyz
 *
 * Not to be confused with the older, unrelated "Elysium" chain (IDs 1338/1339, LAVA).
 */
export const ELYSIUM_CHAIN_ID = 99901 as const;
export const ELYSIUM_CHAIN_ID_HEX = "0x1863d" as const;

export const elysium = defineChain({
  id: ELYSIUM_CHAIN_ID,
  name: "Elysium",
  nativeCurrency: {
    name: "HYPE",
    symbol: "HYPE",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: [publicEnv.rpcUrl || ELYSIUM_DEFAULT_RPC],
    },
  },
  blockExplorers: {
    default: {
      name: "Elysium Explorer",
      url: publicEnv.explorerUrl || ELYSIUM_DEFAULT_EXPLORER,
    },
  },
  contracts: {
    // Canonical Multicall3 — bytecode verified on Elysium via eth_getCode.
    multicall3: {
      address: "0xcA11bde05977b3631167028862bE2a173976CA11",
    },
  },
});

/**
 * Parameters for `wallet_addEthereumChain`. Always advertises the public RPC so that
 * a private/provider RPC configured for the app is never pushed into users' wallets.
 */
export const elysiumAddChainParameters = {
  chainId: ELYSIUM_CHAIN_ID_HEX,
  chainName: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: [ELYSIUM_DEFAULT_RPC],
  blockExplorerUrls: [ELYSIUM_DEFAULT_EXPLORER],
} as const;

const explorerBase = () => elysium.blockExplorers.default.url.replace(/\/$/, "");

export const explorer = {
  address: (address: Address | string) => `${explorerBase()}/address/${address}`,
  tx: (hash: Hash | string) => `${explorerBase()}/tx/${hash}`,
  block: (block: bigint | number | string) => `${explorerBase()}/block/${block.toString()}`,
  home: () => explorerBase(),
};

export function isElysium(chainId: number | undefined | null): boolean {
  return chainId === ELYSIUM_CHAIN_ID;
}
