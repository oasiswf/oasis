import { createConfig, http, type CreateConnectorFn } from "wagmi";
import { coinbaseWallet, injected, mock, walletConnect } from "wagmi/connectors";
import { defineChain } from "viem";
import { elysium } from "@/lib/chains/elysium";
import { publicEnv } from "@/lib/env";

/**
 * A second chain used ONLY in the Playwright e2e build to exercise the
 * "wrong network → Switch to Elysium" flow with the mock connector.
 */
const e2eWrongChain = defineChain({
  id: 31337,
  name: "Local Test Network",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [publicEnv.rpcUrl] } },
});

/** Anvil's first default account — public test key material, local chains only. */
const E2E_ACCOUNT = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266" as const;

function buildConnectors(): CreateConnectorFn[] {
  if (publicEnv.e2e) {
    return [mock({ accounts: [E2E_ACCOUNT], features: { reconnect: true } })];
  }
  const connectors: CreateConnectorFn[] = [
    // EIP-6963 discovery surfaces MetaMask, Rabby and other injected wallets individually.
    injected({ shimDisconnect: true }),
  ];
  if (publicEnv.walletConnectProjectId) {
    connectors.push(
      walletConnect({
        projectId: publicEnv.walletConnectProjectId,
        showQrModal: true,
        metadata: {
          name: "Oasis",
          description: "Fractional RWA pools on Elysium",
          url: publicEnv.appUrl,
          icons: [`${publicEnv.appUrl}/brand/oasis-app-icon.png`],
        },
      }),
    );
  }
  connectors.push(coinbaseWallet({ appName: "Oasis", appLogoUrl: `${publicEnv.appUrl}/brand/oasis-app-icon.png` }));
  return connectors;
}

export const wagmiConfig = publicEnv.e2e
  ? createConfig({
      // In e2e the wallet starts on the wrong chain so the switch flow is exercised.
      chains: [e2eWrongChain, elysium],
      connectors: buildConnectors(),
      transports: { [elysium.id]: http(publicEnv.rpcUrl), [e2eWrongChain.id]: http(publicEnv.rpcUrl) },
      batch: { multicall: false },
      ssr: true,
    })
  : createConfig({
      chains: [elysium],
      connectors: buildConnectors(),
      transports: { [elysium.id]: http(publicEnv.rpcUrl, { batch: true, retryCount: 2 }) },
      batch: { multicall: true },
      ssr: true,
    });

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}
