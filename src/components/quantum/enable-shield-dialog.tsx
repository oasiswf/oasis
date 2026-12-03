"use client";

import { useState } from "react";
import { useAccount, useConfig } from "wagmi";
import { readContract } from "wagmi/actions";
import { Dialog } from "@/components/ui/dialog";
import { AlertIcon, CheckIcon, CopyIcon, ExternalIcon, ShieldIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { elysium, explorer } from "@/lib/chains/elysium";
import { oasisPoolAbi } from "@/lib/contracts";
import { shortenAddress } from "@/lib/formatters";
import { encodeKit, generateSeed, parseKit } from "@/lib/pq/kit";
import { DEFAULT_BOOK_HEIGHT, deriveKeyBook } from "@/lib/pq/wots";
import { usePoolTx } from "./use-pool-tx";
import type { ShieldState } from "./use-shield";

type Step = "intro" | "kit" | "confirm" | "register";

/**
 * Generates (or imports) a recovery kit entirely in the browser, makes the user save and
 * confirm it, then registers the key commitment on each selected pool. The seed never leaves
 * the browser and is not persisted anywhere by Oasis.
 */
export function EnableShieldDialog({
  open,
  onClose,
  targets,
}: {
  open: boolean;
  onClose: () => void;
  targets: ShieldState[];
}) {
  const { address } = useAccount();
  const config = useConfig();
  const tx = usePoolTx();
  const [step, setStep] = useState<Step>("intro");
  const [acknowledged, setAcknowledged] = useState(false);
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [seed] = useState(() => generateSeed());
  const [importText, setImportText] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [progress, setProgress] = useState<Record<string, "pending" | "done" | "error">>({});
  const [error, setError] = useState<string | null>(null);
  const [deriving, setDeriving] = useState<{ poolId: string; fraction: number } | null>(null);

  const imported = mode === "existing" ? parseKit(importText) : null;
  const activeSeed = mode === "new" ? seed : imported?.ok ? imported.seed : null;
  const kit = encodeKit(seed);
  const checksumPart = kit.slice(-8);

  function close() {
    onClose();
    setTimeout(() => {
      setStep("intro");
      setConfirmText("");
      setProgress({});
      setError(null);
      tx.reset();
    }, 250);
  }

  function download() {
    const text = [
      "OASIS QUANTUM SHIELD — RECOVERY KIT",
      "",
      kit,
      "",
      `Wallet: ${address}`,
      `Network: Elysium (chain ${elysium.id})`,
      `Created: ${new Date().toISOString()}`,
      "",
      "This kit is the ONLY way to refund or move your shielded Oasis positions.",
      "Store it offline (paper or an encrypted vault). Anyone with it can move your shielded positions.",
      "Oasis never stores it and cannot recover it.",
      "If lost: request an unshield from your wallet — it completes after a 7-day public delay.",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "oasis-quantum-recovery-kit.txt";
    a.click();
    URL.revokeObjectURL(url);
    setSaved(true);
  }

  async function register() {
    if (!address || !activeSeed) return;
    setError(null);
    for (const t of targets) {
      if (progress[t.pool.id] === "done") continue;
      setProgress((p) => ({ ...p, [t.pool.id]: "pending" }));
      // Each pool gets its own key book for the account's current epoch, derived from the kit.
      const epoch = (await readContract(config, {
        address: t.contract,
        abi: oasisPoolAbi,
        functionName: "quantumEpoch",
        args: [address],
        chainId: elysium.id,
      })) as bigint;
      setDeriving({ poolId: t.pool.id, fraction: 0 });
      const book = await deriveKeyBook(activeSeed, t.contract, BigInt(epoch), DEFAULT_BOOK_HEIGHT, (fraction) =>
        setDeriving({ poolId: t.pool.id, fraction }),
      );
      setDeriving(null);
      const ok = await tx.send(t.contract, "registerQuantumKey", [book.root, book.pubSeed, book.height]);
      setProgress((p) => ({ ...p, [t.pool.id]: ok ? "done" : "error" }));
      if (!ok) {
        setError("Registration stopped. Positions already shielded stay shielded — you can retry the rest.");
        return;
      }
    }
  }

  const allDone = targets.length > 0 && targets.every((t) => progress[t.pool.id] === "done");

  return (
    <Dialog open={open} onClose={close} title="Enable Quantum Shield" variant="sheet" className="sm:max-w-lg">
      {step === "intro" && (
        <div className="space-y-4 text-[14px] leading-relaxed text-muted-strong">
          <p>
            Bind {targets.length === 1 ? "this position" : `${targets.length} positions`} to a{" "}
            <strong className="text-foreground">book of hash-based (WOTS+) post-quantum keys</strong>. Once shielded, your
            wallet signature alone can no longer refund or move it — each action also burns one single-use key from your
            recovery kit.
          </p>
          <ul className="space-y-2 rounded-2xl bg-white/[0.03] p-4 text-[13px]">
            <li className="flex gap-2">
              <CheckIcon size={15} className="mt-0.5 shrink-0 text-elysium-ink" /> Protects Oasis positions if your
              wallet&apos;s elliptic-curve key is ever broken.
            </li>
            <li className="flex gap-2">
              <AlertIcon size={15} className="mt-0.5 shrink-0 text-warn" /> Does not protect other assets in your wallet,
              and does not change Elysium itself.
            </li>
            <li className="flex gap-2">
              <AlertIcon size={15} className="mt-0.5 shrink-0 text-warn" /> Lose the kit and you can only remove the shield
              after a 7-day public delay.
            </li>
          </ul>
          <label className="flex items-start gap-2.5 text-[13px] text-foreground">
            <input type="checkbox" className="mt-0.5" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
            I understand Oasis never stores my recovery kit and cannot recover it for me.
          </label>
          <button
            type="button"
            disabled={!acknowledged}
            onClick={() => setStep("kit")}
            className="h-11 w-full rounded-full bg-elevated text-[14px] font-medium text-white disabled:opacity-50"
          >
            Continue
          </button>
        </div>
      )}

      {step === "kit" && (
        <div className="space-y-4">
          <div role="tablist" className="flex gap-1.5">
            {(["new", "existing"] as const).map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={cn("h-8 rounded-full px-3.5 text-[13px] font-medium", mode === m ? "bg-ink text-on-ink" : "bg-white/[0.05]")}
              >
                {m === "new" ? "New kit" : "I already have a kit"}
              </button>
            ))}
          </div>
          {mode === "new" ? (
            <>
              <p className="text-[13px] text-muted-strong">Generated in your browser. Save it offline before continuing.</p>
              <div className="on-dark rounded-2xl bg-elevated p-4">
                <code data-testid="recovery-kit" className="block font-mono text-[13px] leading-relaxed break-all text-elysium">
                  {kit}
                </code>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(kit).catch(() => undefined);
                    setCopied(true);
                    setSaved(true);
                  }}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-line-strong text-[13px] font-medium"
                >
                  {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />} {copied ? "Copied" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={download}
                  className="inline-flex h-10 flex-1 items-center justify-center rounded-full border border-line-strong text-[13px] font-medium"
                >
                  Download .txt
                </button>
              </div>
              <button
                type="button"
                disabled={!saved}
                onClick={() => setStep("confirm")}
                className="h-11 w-full rounded-full bg-elevated text-[14px] font-medium text-white disabled:opacity-50"
              >
                I saved it
              </button>
            </>
          ) : (
            <>
              <label className="block text-[13px] font-medium">
                Your recovery kit
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  rows={3}
                  spellCheck={false}
                  placeholder="OQS1-…"
                  className="mt-1.5 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 font-mono text-[12.5px]"
                />
              </label>
              {importText && imported && !imported.ok && <p className="text-[12.5px] text-danger">{imported.error}</p>}
              <button
                type="button"
                disabled={!imported?.ok}
                onClick={() => setStep("register")}
                className="h-11 w-full rounded-full bg-elevated text-[14px] font-medium text-white disabled:opacity-50"
              >
                Use this kit
              </button>
            </>
          )}
        </div>
      )}

      {step === "confirm" && (
        <div className="space-y-4">
          <label className="block text-[13px] text-muted-strong">
            Type the last 8 characters of your kit to confirm you saved it.
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value.trim().toLowerCase())}
              placeholder="xxxxxxxx"
              maxLength={8}
              className="mt-2 h-11 w-full rounded-xl border border-line bg-surface-2 px-3 font-mono text-[15px] tracking-widest text-foreground"
            />
          </label>
          <button
            type="button"
            disabled={confirmText !== checksumPart}
            onClick={() => setStep("register")}
            className="h-11 w-full rounded-full bg-elevated text-[14px] font-medium text-white disabled:opacity-50"
          >
            Confirm
          </button>
        </div>
      )}

      {step === "register" && (
        <div className="space-y-4">
          <p className="text-[13px] text-muted-strong">
            Your browser generates a book of 64 one-time post-quantum keys per pool, then one transaction registers its
            fingerprint. Nothing secret goes onchain.
          </p>
          <ul className="space-y-2">
            {targets.map((t) => (
              <li key={t.pool.id} className="flex items-center justify-between rounded-2xl border border-line px-4 py-3 text-[13.5px]">
                <span className="font-medium">{t.pool.asset.name}</span>
                <span className="text-[12.5px] text-muted">
                  {progress[t.pool.id] === "done" ? (
                    <span className="inline-flex items-center gap-1 text-elysium-ink">
                      <ShieldIcon size={14} /> Shielded
                    </span>
                  ) : deriving?.poolId === t.pool.id ? (
                    `Generating 64 keys… ${Math.round(deriving.fraction * 100)}%`
                  ) : progress[t.pool.id] === "pending" ? (
                    tx.state.status === "wallet" ? "Confirm in wallet" : "Confirming…"
                  ) : progress[t.pool.id] === "error" ? (
                    <span className="text-danger">Failed</span>
                  ) : (
                    shortenAddress(t.contract)
                  )}
                </span>
              </li>
            ))}
          </ul>
          {(tx.state.status === "pending" || tx.state.status === "success") && (
            <a
              href={explorer.tx(tx.state.hash)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[12px] text-muted hover:text-foreground"
            >
              {shortenAddress(tx.state.hash, 8)} <ExternalIcon size={12} />
            </a>
          )}
          {error && <Notice tone="danger">{tx.state.status === "error" ? `${tx.state.error} ${error}` : error}</Notice>}
          {allDone ? (
            <button type="button" onClick={close} className="h-11 w-full rounded-full bg-elysium text-[14px] font-semibold text-dark">
              Done — positions shielded
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void register()}
              disabled={tx.state.status === "wallet" || tx.state.status === "pending" || !activeSeed}
              className="h-11 w-full rounded-full bg-elevated text-[14px] font-medium text-white disabled:opacity-50"
            >
              {Object.keys(progress).length ? "Retry" : `Shield ${targets.length === 1 ? "position" : `${targets.length} positions`}`}
            </button>
          )}
        </div>
      )}
    </Dialog>
  );
}
