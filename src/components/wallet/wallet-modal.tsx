"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useConnect, type Connector } from "wagmi";
import { Dialog } from "@/components/ui/dialog";
import { AlertIcon, ArrowRight, WalletIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/primitives";
import { humanizeWalletError } from "@/lib/wallet/errors";

const WalletModalContext = createContext<{ openConnect: () => void }>({ openConnect: () => {} });

export function useConnectModal() {
  return useContext(WalletModalContext);
}

export function WalletModalProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openConnect = useCallback(() => setOpen(true), []);
  const value = useMemo(() => ({ openConnect }), [openConnect]);
  return (
    <WalletModalContext.Provider value={value}>
      {children}
      <ConnectDialog open={open} onClose={() => setOpen(false)} />
    </WalletModalContext.Provider>
  );
}

function connectorLabel(c: Connector) {
  if (c.id === "injected") return "Browser wallet";
  return c.name;
}

function ConnectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { connectors, connectAsync, isPending, variables } = useConnect();
  const [error, setError] = useState<string | null>(null);

  // EIP-6963 wallets (MetaMask, Rabby, …) appear individually; hide the generic injected
  // entry when a specific one is present.
  const list = useMemo(() => {
    const discovered = connectors.filter((c) => c.type === "injected" && c.id !== "injected");
    return connectors.filter((c) => !(c.id === "injected" && discovered.length > 0));
  }, [connectors]);

  const hasBrowserWallet = typeof window !== "undefined" && Boolean((window as { ethereum?: unknown }).ethereum);

  async function connect(connector: Connector) {
    setError(null);
    try {
      // Connect on whatever network the wallet is on; the UI then offers "Switch to Elysium".
      await connectAsync({ connector });
      onClose();
    } catch (e) {
      const message = humanizeWalletError(e, "Could not connect wallet.");
      setError(/rejected/i.test(message) ? "Wallet rejected the connection." : message);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => {
        setError(null);
        onClose();
      }}
      title="Connect wallet"
      description="Use any EVM wallet. No Oasis account or email required."
      variant="sheet"
    >
      <ul className="space-y-2">
        {list.map((connector) => {
          const pending = isPending && variables?.connector && "id" in variables.connector && variables.connector.id === connector.id;
          const unavailable = connector.id === "injected" && !hasBrowserWallet;
          return (
            <li key={connector.uid}>
              <button
                type="button"
                onClick={() => connect(connector)}
                disabled={isPending || unavailable}
                className="group flex w-full items-center gap-3 rounded-2xl border border-line bg-surface-2 px-4 py-3.5 text-left transition-colors hover:border-line-strong hover:bg-surface disabled:opacity-50"
              >
                <span className="grid size-9 place-items-center overflow-hidden rounded-xl bg-elevated text-elysium">
                  {connector.icon ? (
                    // eslint-disable-next-line @next/next/no-img-element -- data: URI icon supplied by the wallet (EIP-6963)
                    <img src={connector.icon} alt="" className="size-9" />
                  ) : (
                    <WalletIcon size={18} />
                  )}
                </span>
                <span className="flex-1">
                  <span className="block text-[15px] font-medium">{connectorLabel(connector)}</span>
                  <span className="block text-xs text-muted">
                    {pending
                      ? "Confirm in your wallet…"
                      : unavailable
                        ? "No browser wallet detected"
                        : connector.id === "walletConnect"
                          ? "Scan with a mobile wallet"
                          : "Connect"}
                  </span>
                </span>
                <ArrowRight size={16} className="text-muted transition-transform group-hover:translate-x-0.5" />
              </button>
            </li>
          );
        })}
      </ul>
      {!hasBrowserWallet && (
        <p className="mt-4 text-xs leading-relaxed text-muted">
          No browser wallet found. Install MetaMask or Rabby, or use a WalletConnect-compatible mobile wallet.
        </p>
      )}
      {error && (
        <Notice tone="danger" className="mt-4 flex items-center gap-2">
          <AlertIcon size={16} /> {error}
        </Notice>
      )}
      <p className="mt-5 text-[11.5px] leading-relaxed text-muted">
        Oasis runs on Elysium (chain ID 99901). Connecting does not move funds. Every contribution is a transaction you
        approve in your wallet.
      </p>
    </Dialog>
  );
}
