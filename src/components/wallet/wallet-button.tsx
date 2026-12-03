"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useAccount, useConnect, useDisconnect } from "wagmi";
import { Dialog } from "@/components/ui/dialog";
import {
  AlertIcon,
  CheckIcon,
  ChevronDown,
  CopyIcon,
  ExternalIcon,
  LayersIcon,
  LogoutIcon,
} from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { explorer } from "@/lib/chains/elysium";
import { formatTokenAmount, shortenAddress } from "@/lib/formatters";
import { useElysiumNetwork, useHypeBalance } from "./hooks";
import { useConnectModal } from "./wallet-modal";
import { ElysiumMark } from "@/components/brand/elysium-mark";

function useMounted() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

function useIsSmallScreen() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(max-width: 639px)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(max-width: 639px)").matches,
    () => false,
  );
}

export function WalletButton({ className, fullWidth }: { className?: string; fullWidth?: boolean }) {
  const mounted = useMounted();
  const { address, isConnected, isReconnecting } = useAccount();
  // Only reflect connects the user started (not wagmi's silent reconnect probe on page load).
  const { isPending: isConnecting } = useConnect();
  const { openConnect } = useConnectModal();
  const { isWrongNetwork } = useElysiumNetwork();
  const [open, setOpen] = useState(false);
  const small = useIsSmallScreen();
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);

  if (!mounted || isReconnecting) {
    return <Skeleton className={cn("h-9 w-[132px] rounded-full", fullWidth && "w-full")} />;
  }

  if (!isConnected || !address) {
    return (
      <button
        type="button"
        onClick={openConnect}
        disabled={isConnecting}
        className={cn(
          "inline-flex h-9 items-center justify-center gap-2 rounded-full bg-elevated px-4 text-[13px] font-medium text-white transition-colors hover:bg-ink/90 disabled:opacity-60",
          fullWidth && "w-full",
          className,
        )}
      >
        {isConnecting ? "Connecting…" : "Connect Wallet"}
      </button>
    );
  }

  return (
    <div className={cn("relative", fullWidth && "w-full", className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup={small ? "dialog" : "menu"}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-full border bg-surface pr-2.5 pl-2 text-[13px] font-medium transition-colors",
          isWrongNetwork ? "border-[rgba(138,90,0,0.35)] text-warn" : "border-line-strong hover:border-foreground/30",
          fullWidth && "w-full justify-between",
        )}
      >
        <span className="flex items-center gap-2">
          <span
            className={cn("size-2 rounded-full", isWrongNetwork ? "bg-[#d39b1f]" : "bg-elysium ring-2 ring-elysium/30")}
            aria-hidden
          />
          <span className="tabular font-mono text-[12.5px]">{shortenAddress(address)}</span>
          {isWrongNetwork && <span className="sr-only">(wrong network)</span>}
        </span>
        <ChevronDown size={14} className={cn("transition-transform", open && "rotate-180")} />
      </button>

      {small ? (
        <Dialog open={open} onClose={close} title="Wallet" variant="sheet">
          <AccountMenuContent id={menuId} address={address} onNavigate={close} />
        </Dialog>
      ) : (
        <Popover open={open} onClose={close} triggerRef={triggerRef} id={menuId}>
          <AccountMenuContent address={address} onNavigate={close} />
        </Popover>
      )}
    </div>
  );
}

function Popover({
  open,
  onClose,
  triggerRef,
  id,
  children,
}: {
  open: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  id: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const first = ref.current?.querySelector<HTMLElement>("a, button");
    first?.focus();
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (ref.current?.contains(target) || triggerRef.current?.contains(target)) return;
      onClose();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        triggerRef.current?.focus();
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
        const index = items.indexOf(document.activeElement as HTMLElement);
        const next = event.key === "ArrowDown" ? (index + 1) % items.length : (index - 1 + items.length) % items.length;
        items[next]?.focus();
        event.preventDefault();
      }
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, triggerRef]);

  if (!open) return null;
  return (
    <div
      ref={ref}
      id={id}
      role="menu"
      aria-label="Wallet menu"
      className="absolute top-[calc(100%+10px)] right-0 z-50 w-[300px] rounded-[22px] border border-line bg-surface p-3 shadow-lift"
    >
      {children}
    </div>
  );
}

function AccountMenuContent({ address, onNavigate, id }: { address: `0x${string}`; onNavigate: () => void; id?: string }) {
  const { disconnect } = useDisconnect();
  const balance = useHypeBalance(address);
  const { isWrongNetwork, switchToElysium, isSwitching } = useElysiumNetwork();
  const [copied, setCopied] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  const item =
    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] transition-colors hover:bg-white/[0.04] focus-visible:bg-white/[0.04]";

  return (
    <div id={id}>
      <div className="rounded-2xl bg-elevated p-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[13px]" title={address}>
            {shortenAddress(address, 6)}
          </span>
          <span
            className={cn(
              "inline-flex h-5 items-center gap-1 rounded-full px-2 text-[10.5px] font-semibold tracking-wide uppercase",
              isWrongNetwork ? "bg-[#3a2a06] text-[#f3c35b]" : "bg-elysium/15 text-elysium",
            )}
          >
            {!isWrongNetwork && <ElysiumMark size={11} />}
            {isWrongNetwork ? "Wrong network" : "Elysium"}
          </span>
        </div>
        <div className="mt-4 text-[10.5px] font-semibold tracking-[0.12em] text-dark-muted uppercase">HYPE balance</div>
        <div className="tabular mt-1 text-[22px] font-semibold">
          {balance.isLoading ? (
            <Skeleton className="h-6 w-24" />
          ) : balance.isError ? (
            <span className="text-sm font-normal text-dark-muted">Unavailable</span>
          ) : (
            <>
              {formatTokenAmount(balance.data?.value ?? 0n, 18, { maxFractionDigits: 4 })}{" "}
              <span className="text-sm font-medium text-dark-muted">HYPE</span>
            </>
          )}
        </div>
        {isWrongNetwork && (
          <button
            type="button"
            onClick={async () => {
              setSwitchError(null);
              const r = await switchToElysium();
              if (!r.ok) setSwitchError(r.error);
            }}
            disabled={isSwitching}
            className="mt-3 inline-flex h-8 w-full items-center justify-center rounded-full bg-elysium text-[13px] font-medium text-dark disabled:opacity-60"
          >
            {isSwitching ? "Switching…" : "Switch to Elysium"}
          </button>
        )}
        {switchError && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-[#f3c35b]">
            <AlertIcon size={13} /> {switchError}
          </p>
        )}
      </div>
      <nav className="mt-2 flex flex-col" aria-label="Wallet actions">
        <Link href="/portfolio" role="menuitem" className={item} onClick={onNavigate}>
          <LayersIcon size={17} className="text-muted" /> Portfolio
        </Link>
        <button type="button" role="menuitem" className={item} onClick={copy}>
          {copied ? <CheckIcon size={17} className="text-elysium-ink" /> : <CopyIcon size={17} className="text-muted" />}
          {copied ? "Address copied" : "Copy address"}
        </button>
        <a
          role="menuitem"
          className={item}
          href={explorer.address(address)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onNavigate}
        >
          <ExternalIcon size={17} className="text-muted" /> View on explorer
        </a>
        <div className="my-1 h-px bg-line" />
        <button
          type="button"
          role="menuitem"
          className={cn(item, "text-danger")}
          onClick={() => {
            disconnect();
            onNavigate();
          }}
        >
          <LogoutIcon size={17} /> Disconnect
        </button>
      </nav>
    </div>
  );
}
