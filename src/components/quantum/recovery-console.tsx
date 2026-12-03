"use client";

import { useMemo, useState } from "react";
import { encodeAbiParameters, getAddress, isAddress, keccak256, zeroAddress, type Address, type Hex } from "viem";
import { useAccount, useConfig } from "wagmi";
import { readContract } from "wagmi/actions";
import { CheckIcon, ExternalIcon, ShieldIcon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/primitives";
import { useElysiumNetwork } from "@/components/wallet/hooks";
import { useConnectModal } from "@/components/wallet/wallet-modal";
import { cn } from "@/lib/cn";
import { elysium, explorer } from "@/lib/chains/elysium";
import { oasisPoolAbi } from "@/lib/contracts";
import { formatTokenAmount, shortenAddress } from "@/lib/formatters";
import { parseKit } from "@/lib/pq/kit";
import {
  computeRoot,
  DEFAULT_BOOK_HEIGHT,
  deriveKeyBook,
  keysRemaining,
  nextUnusedLeaf,
  QUANTUM_ACTION,
  signWithBook,
  type KeyBook,
} from "@/lib/pq/wots";
import type { PublicPool } from "@/lib/pools/types";
import { usePoolTx } from "./use-pool-tx";

type Action = "refund" | "migrate" | "veto" | "rotate";

interface Checked {
  pool: PublicPool;
  contract: Address;
  account: Address;
  seed: Hex;
  book: KeyBook;
  epoch: bigint;
  keysLeft: number;
  contribution: bigint;
  refundable: boolean;
  migration: boolean;
  unshieldPending: boolean;
}

type KeysetTuple = readonly [Hex, Hex, number, bigint, bigint];

/**
 * Uses a recovery kit to refund, move, rotate or defend a shielded position. Works from ANY
 * connected wallet (it only pays gas); authority comes from a WOTS+ one-time signature built
 * locally in the browser and bound to the chosen action and destination.
 */
export function RecoveryConsole({ pools, initialAccount, initialPool }: { pools: PublicPool[]; initialAccount?: string; initialPool?: string }) {
  const config = useConfig();
  const { address, isConnected } = useAccount();
  const { openConnect } = useConnectModal();
  const { isWrongNetwork, switchToElysium } = useElysiumNetwork();
  const tx = usePoolTx();

  const eligible = useMemo(() => pools.filter((p) => p.contractAddress && !p.locked), [pools]);
  const [kitText, setKitText] = useState("");
  const [account, setAccount] = useState(initialAccount ?? "");
  const [poolSlug, setPoolSlug] = useState(eligible.find((p) => p.slug === initialPool)?.slug ?? eligible[0]?.slug ?? "");
  const [checked, setChecked] = useState<Checked | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [action, setAction] = useState<Action>("migrate");
  const [destination, setDestination] = useState("");
  const [destError, setDestError] = useState<string | null>(null);

  const effectiveAccount = account || address || "";
  const read = (contract: Address, functionName: string, args: readonly unknown[] = []) =>
    readContract(config, { address: contract, abi: oasisPoolAbi, functionName, args, chainId: elysium.id } as never);

  async function check() {
    setChecked(null);
    setCheckError(null);
    tx.reset();
    const kit = parseKit(kitText);
    if (!kit.ok) return setCheckError(kit.error);
    if (!isAddress(effectiveAccount)) return setCheckError("Enter the wallet address that holds the shielded position.");
    const pool = eligible.find((p) => p.slug === poolSlug);
    if (!pool?.contractAddress) return setCheckError("Choose a pool.");
    const contract = pool.contractAddress;
    setWorking("Reading the shield from Elysium…");
    try {
      const holder = getAddress(effectiveAccount);
      const [keyset, contribution, refundable, migration, unshieldAt] = (await Promise.all([
        read(contract, "keysetOf", [holder]),
        read(contract, "contributionOf", [holder]),
        read(contract, "refundsAvailable"),
        read(contract, "positionMigration"),
        read(contract, "unshieldAvailableAt", [holder]),
      ])) as [KeysetTuple, bigint, boolean, boolean, bigint];
      const [root, , height, epoch, bitmap] = keyset;
      if (BigInt(root) === 0n) return setCheckError("This position is not shielded.");

      setWorking("Regenerating your key book…");
      const book = await deriveKeyBook(kit.seed, contract, BigInt(epoch), Number(height), (f) =>
        setWorking(`Regenerating your key book… ${Math.round(f * 100)}%`),
      );
      if (book.root.toLowerCase() !== root.toLowerCase()) {
        return setCheckError("This recovery kit does not match the shield on this position.");
      }
      const c: Checked = {
        pool,
        contract,
        account: holder,
        seed: kit.seed,
        book,
        epoch: BigInt(epoch),
        keysLeft: keysRemaining(BigInt(bitmap), Number(height)),
        contribution: BigInt(contribution),
        refundable,
        migration,
        unshieldPending: BigInt(unshieldAt) > 0n,
      };
      setChecked(c);
      setAction(c.keysLeft <= 1 ? "rotate" : c.unshieldPending ? "veto" : c.refundable ? "refund" : c.migration ? "migrate" : "rotate");
      setDestination(address ?? "");
    } catch {
      setCheckError("Couldn't read the pool from Elysium. Try again shortly.");
    } finally {
      setWorking(null);
    }
  }

  async function execute() {
    if (!checked) return;
    setDestError(null);
    const { contract, account: holder, book, seed } = checked;
    let to: Address = zeroAddress;
    if (action === "refund" || action === "migrate") {
      if (!isAddress(destination)) return setDestError("Enter a valid destination address.");
      to = getAddress(destination);
      if (action === "migrate") {
        if (to === holder) return setDestError("Choose a different wallet than the current holder.");
        const [existing, shielded] = (await Promise.all([read(contract, "contributionOf", [to]), read(contract, "isShielded", [to])])) as [bigint, boolean];
        if (existing > 0n || shielded) return setDestError("The destination must be a fresh wallet with no position in this pool.");
      }
    }

    // Always pick the leaf from the latest onchain bitmap (another device may have used keys).
    const keyset = (await read(contract, "keysetOf", [holder])) as KeysetTuple;
    const epoch = BigInt(keyset[3]);
    if (epoch !== checked.epoch) return setDestError("This shield has rotated since you checked. Press “Check kit” again.");
    const leaf = nextUnusedLeaf(BigInt(keyset[4]), book.height);
    if (leaf < 0) return setDestError("No unused keys remain in this book.");

    let extra: Hex = `0x${"0".repeat(64)}`;
    let next: KeyBook | null = null;
    if (action === "rotate") {
      setWorking("Generating your next key book…");
      next = await deriveKeyBook(seed, contract, epoch + 1n, DEFAULT_BOOK_HEIGHT, (f) => setWorking(`Generating your next key book… ${Math.round(f * 100)}%`));
      setWorking(null);
      extra = keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "bytes32" }, { type: "uint8" }], [next.root, next.pubSeed, next.height]));
    }

    const actionId = { refund: QUANTUM_ACTION.Refund, migrate: QUANTUM_ACTION.Migrate, veto: QUANTUM_ACTION.VetoUnshield, rotate: QUANTUM_ACTION.Rotate }[action];
    // The digest comes from the contract itself, so the signed message is exactly what it verifies.
    const digest = (await read(contract, "quantumDigest", [actionId, holder, to, epoch, leaf, extra])) as Hex;
    const proof = signWithBook(seed, book, leaf, digest);
    if (computeRoot(digest, book.pubSeed, book.height, proof) !== book.root) {
      return setDestError("Local signature check failed. Nothing was sent.");
    }

    const ok =
      action === "refund"
        ? await tx.send(contract, "claimRefundShielded", [holder, to, proof])
        : action === "migrate"
          ? await tx.send(contract, "migratePositionShielded", [holder, to, proof])
          : action === "veto"
            ? await tx.send(contract, "vetoUnshield", [holder, proof])
            : await tx.send(contract, "rotateQuantumKeyset", [holder, next!.root, next!.pubSeed, next!.height, proof]);
    if (ok) setChecked(null);
  }

  const busy = tx.state.status === "wallet" || tx.state.status === "pending" || Boolean(working);
  const input = "mt-1.5 h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-[14px] focus:border-line-hover focus:outline-none";
  const lowKeys = checked !== null && checked.keysLeft <= 1;

  return (
    <div className="card p-5 sm:p-7" id="recovery">
      <h2 className="flex items-center gap-2 text-[19px] font-semibold">
        <ShieldIcon size={18} /> Recovery console
      </h2>
      <p className="mt-1.5 text-[13.5px] text-muted-strong">
        Refund, move, rotate or defend a shielded position with your recovery kit. Connect <em>any</em> wallet to pay gas. Your kit is used only in
        this browser and is never sent to Oasis.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="block text-[13px] font-medium sm:col-span-2">
          Recovery kit
          <textarea
            value={kitText}
            onChange={(e) => {
              setKitText(e.target.value);
              setChecked(null);
            }}
            rows={2}
            spellCheck={false}
            autoComplete="off"
            placeholder="OQS1-…"
            className="mt-1.5 w-full rounded-xl border border-line bg-surface-2 px-3 py-2.5 font-mono text-[12.5px] focus:border-line-hover focus:outline-none"
          />
        </label>
        <label className="block text-[13px] font-medium">
          Wallet holding the position
          <input
            value={account}
            onChange={(e) => {
              setAccount(e.target.value.trim());
              setChecked(null);
            }}
            placeholder={address ?? "0x…"}
            className={cn(input, "font-mono text-[13px]")}
          />
        </label>
        <label className="block text-[13px] font-medium">
          Pool
          <select
            value={poolSlug}
            onChange={(e) => {
              setPoolSlug(e.target.value);
              setChecked(null);
            }}
            className={input}
          >
            {eligible.length === 0 && <option value="">No pools with a contract yet</option>}
            {eligible.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.asset.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button type="button" onClick={() => void check()} disabled={busy || !kitText} className="mt-4 h-11 rounded-full bg-ink px-5 text-[14px] font-medium text-on-ink disabled:opacity-50">
        {working && !checked ? "Checking…" : "Check kit"}
      </button>
      {working && <p className="terminal mt-3 text-muted" aria-live="polite">{working.toUpperCase()}</p>}
      {checkError && <Notice tone="danger" className="mt-4">{checkError}</Notice>}

      {checked && (
        <div className="mt-6 rounded-[20px] border border-elysium/40 bg-elysium-soft p-5">
          <p className="flex flex-wrap items-center gap-2 text-[14px] font-medium text-elysium-ink">
            <CheckIcon size={16} /> Kit matches · {checked.pool.asset.name} ·{" "}
            <span className="tabular">{formatTokenAmount(checked.contribution, 18)} HYPE</span> held by <span className="font-mono">{shortenAddress(checked.account)}</span>
          </p>
          <p className="terminal mt-2 text-muted-strong" data-testid="keys-left">
            {checked.keysLeft} OF {checked.book.leaves.length} ONE-TIME KEYS LEFT · BOOK {checked.epoch.toString()}
          </p>
          {lowKeys && <p className="mt-2 text-[12.5px] text-luxury">Only one key is left. Rotate to a fresh book first; your kit derives it automatically.</p>}
          <fieldset className="mt-4">
            <legend className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">Action</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {(
                [
                  ["migrate", "Move position to a new wallet", !lowKeys && checked.migration && checked.contribution > 0n],
                  ["refund", "Refund to a wallet", !lowKeys && checked.refundable && checked.contribution > 0n],
                  ["veto", "Veto pending unshield", !lowKeys && checked.unshieldPending],
                  ["rotate", "Rotate to a fresh key book", checked.keysLeft >= 1],
                ] as const
              ).map(([value, label, enabled]) => (
                <label
                  key={value}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-[13px]",
                    action === value ? "border-foreground bg-surface" : "border-line bg-surface/60",
                    !enabled && "cursor-not-allowed opacity-45",
                  )}
                >
                  <input type="radio" name="action" value={value} checked={action === value} disabled={!enabled} onChange={() => setAction(value)} />
                  {label}
                </label>
              ))}
            </div>
            {!checked.migration && <p className="mt-2 text-[12px] text-muted">This pool does not allow moving positions.</p>}
            {!checked.refundable && <p className="mt-1 text-[12px] text-muted">Refunds open only if the pool is cancelled or closes without settlement.</p>}
          </fieldset>
          {(action === "refund" || action === "migrate") && (
            <label className="mt-4 block text-[13px] font-medium">
              Destination wallet {action === "migrate" ? "(must be fresh)" : ""}
              <input value={destination} onChange={(e) => setDestination(e.target.value.trim())} placeholder="0x…" className={cn(input, "font-mono text-[13px]")} />
            </label>
          )}
          {destError && <p className="mt-2 text-[12.5px] text-danger">{destError}</p>}

          <div className="mt-5">
            {!isConnected ? (
              <button type="button" onClick={openConnect} className="h-11 w-full rounded-full bg-ink text-[14px] font-medium text-on-ink">
                Connect a wallet to pay gas
              </button>
            ) : isWrongNetwork ? (
              <button type="button" onClick={() => void switchToElysium()} className="h-11 w-full rounded-full bg-ink text-[14px] font-medium text-on-ink">
                Switch to Elysium
              </button>
            ) : (
              <button type="button" onClick={() => void execute()} disabled={busy} className="h-11 w-full rounded-full bg-ink text-[14px] font-medium text-on-ink disabled:opacity-60">
                {tx.state.status === "wallet" ? "Confirm in wallet" : tx.state.status === "pending" ? "Transaction submitted" : "Sign with kit & submit"}
              </button>
            )}
          </div>
        </div>
      )}

      {tx.state.status === "success" && (
        <Notice tone="success" className="mt-4">
          <span className="flex flex-wrap items-center gap-2">
            <CheckIcon size={15} /> Done — confirmed on Elysium. That one-time key is now burned.
            <a href={explorer.tx(tx.state.hash)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">
              View transaction <ExternalIcon size={12} />
            </a>
          </span>
        </Notice>
      )}
      {tx.state.status === "error" && <Notice tone="danger" className="mt-4">{tx.state.error}</Notice>}
    </div>
  );
}
