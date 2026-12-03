"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useMemo, useState } from "react";
import type { Hash } from "viem";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAccount, useConfig, useReadContract, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { simulateContract } from "wagmi/actions";
import { AlertIcon, CheckIcon, ExternalIcon, InfoIcon, LockIcon, RefundIcon, ShieldIcon } from "@/components/ui/icons";
import { ProgressBar, Skeleton } from "@/components/ui/primitives";
import { useElysiumNetwork, useHypeBalance, useHypePrice } from "@/components/wallet/hooks";
import { useConnectModal } from "@/components/wallet/wallet-modal";
import { cn } from "@/lib/cn";
import { elysium, explorer } from "@/lib/chains/elysium";
import { oasisPoolAbi } from "@/lib/contracts";
import { formatDateTime, formatTokenAmount, formatUsdEstimate, shortenAddress } from "@/lib/formatters";
import {
  fundingPercent,
  ownershipPercent,
  parseAmountInput,
  progressBps,
  remainingAmount,
  sanitizeAmountKeystrokes,
  validateContribution,
} from "@/lib/pools/math";
import type { PublicPool } from "@/lib/pools/types";
import { humanizeWalletError } from "@/lib/wallet/errors";
import type { PoolChainView } from "./use-pool-onchain";
import { WatchlistButton } from "./watchlist-button";

const QUICK_AMOUNTS = ["0.1", "0.25", "0.5", "1"] as const;

type Stage = "idle" | "checking" | "wallet" | "error";

export function ContributionCard({
  pool,
  chain,
  eligibilityEnabled,
  compact = false,
}: {
  pool: PublicPool;
  chain: PoolChainView;
  eligibilityEnabled: boolean;
  /** Hide pool figures when the page already shows them alongside. */
  compact?: boolean;
}) {
  const { snapshot, userContribution, derived } = chain;
  const { address, isConnected } = useAccount();
  const config = useConfig();
  const queryClient = useQueryClient();
  const { openConnect } = useConnectModal();
  const { isWrongNetwork, switchToElysium, isSwitching } = useElysiumNetwork();
  const balance = useHypeBalance(address);
  const price = useHypePrice();
  const { writeContractAsync } = useWriteContract();
  const router = useRouter();
  const shieldRead = useReadContract({
    address: pool.contractAddress,
    abi: oasisPoolAbi,
    functionName: "isShielded",
    args: address ? [address] : undefined,
    chainId: elysium.id,
    query: { enabled: Boolean(address && pool.contractAddress) },
  });
  const shielded = shieldRead.data === true;

  const inputId = useId();
  const hintId = useId();

  const [amount, setAmount] = useState("");
  const [stage, setStage] = useState<Stage>("idle");
  const [error, setError] = useState<string | null>(null);
  const [hash, setHash] = useState<Hash | undefined>();
  const [action, setAction] = useState<"contribute" | "refund">("contribute");

  const receipt = useWaitForTransactionReceipt({ hash, chainId: elysium.id, query: { enabled: Boolean(hash) } });
  const confirmed = Boolean(hash && receipt.data?.status === "success");
  const reverted = Boolean(hash && (receipt.data?.status === "reverted" || receipt.isError));
  const submitted = Boolean(hash && !receipt.data && !receipt.isError);

  // After a confirmed transaction: refresh contract state, balances, portfolio activity.
  const refetch = chain.refetch;
  const balanceRefetch = balance.refetch;
  useEffect(() => {
    if (!confirmed) return;
    void refetch();
    void balanceRefetch();
    void queryClient.invalidateQueries({ queryKey: ["activity"] });
    void queryClient.invalidateQueries({ queryKey: ["readContracts"] });
  }, [confirmed, refetch, balanceRefetch, queryClient]);

  const decimals = pool.contributionAsset.decimals;
  const symbol = pool.contributionAsset.symbol;
  const isNative = pool.contributionAsset.type === "native";

  const target = snapshot?.poolTarget;
  const total = snapshot?.totalContributed ?? 0n;
  const remaining = target !== undefined ? remainingAmount(target, total) : undefined;
  const finalized = snapshot?.state === "Finalized";
  const shareDenominator = finalized ? snapshot?.finalizedTotal ?? 0n : total;

  const parsed = useMemo(() => (amount ? parseAmountInput(amount, decimals) : null), [amount, decimals]);
  const validation = useMemo(() => {
    if (!parsed) return null;
    if (!parsed.ok) return parsed.error;
    if (!snapshot || remaining === undefined) return null;
    return validateContribution({
      amount: parsed.value,
      minimum: snapshot.minContribution,
      walletCap: snapshot.maxContribution,
      walletContributed: userContribution ?? 0n,
      remaining,
      balance: isConnected && !isWrongNetwork ? balance.data?.value : undefined,
    });
  }, [parsed, snapshot, remaining, userContribution, balance.data?.value, isConnected, isWrongNetwork]);

  const usd =
    parsed?.ok && price.data?.usd && isNative ? formatUsdEstimate(parsed.value, decimals, price.data.usd) : null;

  const busy = stage === "checking" || stage === "wallet" || submitted;

  function resetTx() {
    setHash(undefined);
    setStage("idle");
    setError(null);
  }

  async function contribute() {
    if (!address || !pool.contractAddress || !parsed?.ok || validation) return;
    resetTx();
    setAction("contribute");
    try {
      if (eligibilityEnabled) {
        setStage("checking");
        const res = await fetch("/api/eligibility", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ wallet: address, poolId: pool.id }),
        });
        const body = (await res.json().catch(() => null)) as { eligible?: boolean; reasons?: string[] } | null;
        if (!res.ok || !body?.eligible) {
          setStage("error");
          setError(body?.reasons?.[0] ?? "Eligibility could not be confirmed for this wallet.");
          return;
        }
      }
      setStage("wallet");
      // Simulate first so contract reverts surface as clear messages before the wallet opens.
      const { request } = await simulateContract(config, {
        address: pool.contractAddress,
        abi: oasisPoolAbi,
        functionName: "contribute",
        value: parsed.value,
        account: address,
        chainId: elysium.id,
      });
      const txHash = await writeContractAsync(request);
      setHash(txHash);
      setStage("idle");
    } catch (e) {
      setStage("error");
      setError(humanizeWalletError(e));
    }
  }

  async function claimRefund() {
    if (!address || !pool.contractAddress) return;
    resetTx();
    setAction("refund");
    try {
      setStage("wallet");
      const { request } = await simulateContract(config, {
        address: pool.contractAddress,
        abi: oasisPoolAbi,
        functionName: "claimRefund",
        account: address,
        chainId: elysium.id,
      });
      const txHash = await writeContractAsync(request);
      setHash(txHash);
      setStage("idle");
    } catch (e) {
      setStage("error");
      setError(humanizeWalletError(e, "Refund failed."));
    }
  }

  const hasPosition = (userContribution ?? 0n) > 0n;
  const refundMode = derived.refundable;
  const recoveryHref = `/quantum?account=${address}&pool=${pool.slug}`;

  // ── Primary call to action ────────────────────────────────────────────────
  let cta: { label: string; onClick?: () => void; disabled?: boolean; tone?: "primary" | "muted" } = {
    label: "Contribute",
    disabled: true,
  };
  if (!isConnected) cta = { label: "Connect Wallet", onClick: openConnect, tone: "primary" };
  else if (isWrongNetwork)
    cta = {
      label: isSwitching ? "Switching…" : "Switch to Elysium",
      disabled: isSwitching,
      onClick: async () => {
        setError(null);
        const r = await switchToElysium();
        if (!r.ok) {
          setStage("error");
          setError(r.error);
        }
      },
      tone: "primary",
    };
  else if (derived.status === "LOCKED") cta = { label: "Pool Locked", disabled: true, tone: "muted" };
  else if (!pool.contractAddress) cta = { label: "Opening soon", disabled: true, tone: "muted" };
  else if (chain.isLoading) cta = { label: "Loading pool…", disabled: true, tone: "muted" };
  else if (chain.isError) cta = { label: "Elysium RPC unavailable", disabled: true, tone: "muted" };
  else if (refundMode) {
    if (confirmed && action === "refund") cta = { label: "Refund claimed", disabled: true, tone: "muted" };
    else if (hasPosition && shielded)
      cta = { label: "Refund with recovery kit", onClick: () => router.push(recoveryHref), tone: "primary" };
    else if (hasPosition)
      cta = {
        label: stage === "wallet" ? "Confirm in wallet" : submitted ? "Transaction submitted" : "Claim Refund",
        onClick: claimRefund,
        disabled: busy,
        tone: "primary",
      };
    else cta = { label: "No refund due", disabled: true, tone: "muted" };
  } else if (!derived.acceptsContributions) {
    const labels: Record<string, string> = {
      UPCOMING: "Not open yet",
      FUNDED: "Pool Funded",
      SETTLING: "Pool Funded",
      ACTIVE: "Pool Closed",
      EXITED: "Pool Exited",
      CANCELLED: "Pool Cancelled",
      LIVE: "Contributions paused",
    };
    cta = { label: labels[derived.status] ?? "Unavailable", disabled: true, tone: "muted" };
  } else if (stage === "checking") cta = { label: "Checking eligibility…", disabled: true, tone: "primary" };
  else if (stage === "wallet") cta = { label: "Confirm in wallet", disabled: true, tone: "primary" };
  else if (submitted) cta = { label: "Transaction submitted", disabled: true, tone: "primary" };
  else if (confirmed && action === "contribute") cta = { label: "Contribution confirmed", onClick: () => {
        resetTx();
        setAmount("");
        document.getElementById(inputId)?.focus();
      }, tone: "primary" };
  else
    cta = {
      label: "Contribute",
      onClick: contribute,
      disabled: !parsed?.ok || Boolean(validation),
      tone: "primary",
    };

  const showForm = !refundMode && derived.status !== "LOCKED" && Boolean(pool.contractAddress) && derived.acceptsContributions;

  return (
    <section
      id="contribute"
      aria-labelledby="contribute-heading"
      className="on-dark relative overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface p-5 text-foreground shadow-dark sm:p-6"
    >
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-[radial-gradient(circle,rgba(142,240,181,0.18),transparent_65%)]" />
      <div className="relative">
        <div className="flex items-center justify-between">
          <h2 id="contribute-heading" className="text-[15px] font-semibold">
            {refundMode ? "Refunds" : "Contribute"}
          </h2>
          <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-dark-line px-2.5 text-[10.5px] font-semibold tracking-[0.08em] text-elysium uppercase">
            <span className="size-1.5 rounded-full bg-elysium" aria-hidden /> Elysium
          </span>
        </div>

        {/* Pool figures — all from the contract */}
        {!compact && (
        <>
        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4">
          <Figure label="Pool target" loading={chain.isLoading}>
            {target !== undefined ? `${formatTokenAmount(target, decimals, { maxFractionDigits: 2 })} ${symbol}` : "TBA"}
          </Figure>
          <Figure label="Minimum entry" loading={chain.isLoading}>
            {snapshot ? `${formatTokenAmount(snapshot.minContribution, decimals)} ${symbol}` : "TBA"}
          </Figure>
          <Figure label="Committed" loading={chain.isLoading}>
            {snapshot ? `${formatTokenAmount(total, decimals, { maxFractionDigits: 2 })} ${symbol}` : `0 ${symbol}`}
          </Figure>
          <Figure label="Remaining" loading={chain.isLoading}>
            {remaining !== undefined ? `${formatTokenAmount(remaining, decimals, { maxFractionDigits: 2 })} ${symbol}` : "TBA"}
          </Figure>
        </dl>
        <div className="mt-5">
          <ProgressBar dark bps={snapshot ? progressBps(total, snapshot.poolTarget) : 0} label="Pool funding progress" animate={derived.status === "LIVE"} />
          <div className="tabular mt-2 flex items-center justify-between text-[12.5px]">
            <span className="font-medium text-white">
              {snapshot ? `${fundingPercent(total, snapshot.poolTarget)}% committed` : "0% committed"}
            </span>
            <span className="text-dark-muted">
              {snapshot ? `${snapshot.contributorCount.toString()} contributor${snapshot.contributorCount === 1n ? "" : "s"}` : "—"}
            </span>
          </div>
        </div>
        </>
        )}

        {/* Your position */}
        {isConnected && !isWrongNetwork && hasPosition && snapshot && (
          <div className="mt-5 rounded-2xl border border-elysium/25 bg-elysium/[0.06] p-4">
            <div className="text-[10.5px] font-semibold tracking-[0.12em] text-elysium uppercase">Your position</div>
            <div className="mt-2 flex items-end justify-between gap-3">
              <div className="tabular text-[20px] font-semibold">
                {formatTokenAmount(userContribution ?? 0n, decimals)} <span className="text-[13px] text-dark-muted">{symbol}</span>
              </div>
              <div className="text-right">
                <div className="tabular text-[15px] font-semibold">{ownershipPercent(userContribution ?? 0n, shareDenominator)}%</div>
                <div className="text-[11px] text-dark-muted">{finalized ? "Pool share" : "Estimated pool share"}</div>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-elysium/15 pt-3 text-[12px]">
              <span className="inline-flex items-center gap-1.5 text-dark-muted">
                <ShieldIcon size={13} className={shielded ? "text-elysium" : undefined} />
                Quantum Shield: <span className={shielded ? "text-elysium" : "text-white"}>{shielded ? "On" : "Off"}</span>
              </span>
              <Link href={shielded ? recoveryHref : "/portfolio#quantum"} className="font-medium text-white underline-offset-2 hover:underline">
                {shielded ? "Recovery console" : "Enable"}
              </Link>
            </div>
          </div>
        )}

        {/* Notes */}
        {derived.note && (
          <p className="mt-5 flex gap-2 text-[12.5px] leading-relaxed text-dark-muted">
            <InfoIcon size={15} className="mt-0.5 shrink-0" /> {derived.note}
          </p>
        )}
        {!compact && derived.status === "UPCOMING" && snapshot && (
          <p className="mt-3 text-[12.5px] text-dark-muted">Opens {formatDateTime(snapshot.startTime)}</p>
        )}
        {!compact && derived.status === "LIVE" && snapshot && (
          <p className="mt-3 text-[12.5px] text-dark-muted">Closes {formatDateTime(snapshot.endTime)}</p>
        )}

        {/* Amount entry */}
        {showForm && (
          <div className="mt-6">
            <label htmlFor={inputId} className="flex items-center justify-between text-[12px] text-dark-muted">
              <span>Contribution amount</span>
              {isConnected && !isWrongNetwork && (
                <span className="tabular">
                  Balance:{" "}
                  {balance.isLoading ? "…" : `${formatTokenAmount(balance.data?.value ?? 0n, 18)} HYPE`}
                </span>
              )}
            </label>
            <div
              className={cn(
                "mt-2 flex items-center rounded-2xl border bg-white/[0.04] px-4 transition-colors focus-within:border-elysium/70",
                validation && amount ? "border-[#f3a29a]/60" : "border-dark-line",
              )}
            >
              <input
                id={inputId}
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                placeholder="0.00"
                value={amount}
                onChange={(e) => {
                  if (hash || stage === "error") resetTx();
                  setAmount(sanitizeAmountKeystrokes(e.target.value, decimals));
                }}
                aria-describedby={hintId}
                aria-invalid={Boolean(validation && amount)}
                disabled={busy}
                className="tabular h-14 w-full bg-transparent text-[24px] font-semibold text-white placeholder:text-white/25 focus:outline-none"
              />
              <span className="pl-3 text-[14px] font-semibold text-dark-muted">{symbol}</span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Quick amounts">
              {QUICK_AMOUNTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    resetTx();
                    setAmount(q);
                  }}
                  aria-pressed={amount === q}
                  className={cn(
                    "h-8 rounded-full border px-3 text-[12.5px] font-medium transition-colors",
                    amount === q ? "border-elysium bg-elysium text-dark" : "border-dark-line text-white hover:bg-white/[0.06]",
                  )}
                >
                  {q}
                </button>
              ))}
            </div>
            <p id={hintId} className="mt-2.5 min-h-[18px] text-[12px]" aria-live="polite">
              {validation && amount ? (
                <span className="text-[#f6b3ab]">{validation}</span>
              ) : usd ? (
                <span className="text-dark-muted">≈ {usd} USD (estimate)</span>
              ) : (
                <span className="text-dark-muted">
                  {snapshot && snapshot.maxContribution > 0n
                    ? `Per-wallet limit ${formatTokenAmount(snapshot.maxContribution, decimals)} ${symbol}`
                    : "Funds are held by the pool contract, not a personal wallet."}
                </span>
              )}
            </p>
          </div>
        )}

        {/* Locked / unavailable */}
        {derived.status === "LOCKED" && (
          <div className="mt-6 flex items-center gap-3 rounded-2xl border border-dark-line bg-white/[0.03] p-4 text-[13px] text-dark-muted">
            <LockIcon size={18} className="text-elysium" />
            Pool terms, target and documents are published when this drop unlocks.
          </div>
        )}
        {refundMode && (
          <div className="mt-6 rounded-2xl border border-dark-line bg-white/[0.03] p-4 text-[13px] leading-relaxed text-dark-muted">
            <div className="flex items-center gap-2 font-medium text-white">
              <RefundIcon size={16} className="text-elysium" />
              {derived.status === "CANCELLED" ? "Pool cancelled" : "Pool closed"} — refund available
            </div>
            <p className="mt-1.5">
              {hasPosition
                ? `You can reclaim ${formatTokenAmount(userContribution ?? 0n, decimals)} ${symbol} from the pool contract.`
                : "Contributors can reclaim their full contribution directly from the pool contract."}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={cta.onClick}
          disabled={cta.disabled}
          className={cn(
            "mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold transition-colors",
            cta.tone === "muted"
              ? "border border-dark-line bg-white/[0.04] text-dark-muted"
              : "bg-elysium text-dark hover:bg-elysium-bright disabled:opacity-70",
            "disabled:cursor-not-allowed",
          )}
        >
          {confirmed && <CheckIcon size={17} />}
          {cta.label}
        </button>

        <TxStatus hash={hash} submitted={submitted} confirmed={confirmed} reverted={reverted} action={action} />
        {error && stage === "error" && (
          <p role="alert" className="mt-3 flex items-start gap-2 text-[12.5px] text-[#f6b3ab]">
            <AlertIcon size={15} className="mt-0.5 shrink-0" /> {error}
          </p>
        )}

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-dark-line pt-4">
          <WatchlistButton poolId={pool.id} dark />
          {pool.contractAddress && (
            <a
              href={explorer.address(pool.contractAddress)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[12px] text-dark-muted transition-colors hover:text-white"
            >
              Contract {shortenAddress(pool.contractAddress)} <ExternalIcon size={13} />
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

function Figure({ label, children, loading }: { label: string; children: React.ReactNode; loading?: boolean }) {
  return (
    <div>
      <dt className="text-[10.5px] font-semibold tracking-[0.12em] text-dark-muted uppercase">{label}</dt>
      <dd className="tabular mt-1 text-[15px] font-semibold">{loading ? <Skeleton className="h-4 w-20" /> : children}</dd>
    </div>
  );
}

function TxStatus({
  hash,
  submitted,
  confirmed,
  reverted,
  action,
}: {
  hash?: Hash;
  submitted: boolean;
  confirmed: boolean;
  reverted: boolean;
  action: "contribute" | "refund";
}) {
  if (!hash) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "mt-3 rounded-2xl border p-3.5 text-[12.5px]",
        confirmed ? "border-elysium/40 bg-elysium/[0.08]" : reverted ? "border-[#f3a29a]/40 bg-[#f3a29a]/[0.06]" : "border-dark-line bg-white/[0.03]",
      )}
    >
      <div className="flex items-center gap-2 font-medium text-white">
        {submitted && <span className="live-dot size-2 rounded-full bg-elysium" aria-hidden />}
        {confirmed && <CheckIcon size={15} className="text-elysium" />}
        {reverted && <AlertIcon size={15} className="text-[#f6b3ab]" />}
        {submitted && "Transaction submitted — waiting for confirmation"}
        {confirmed && (action === "refund" ? "Refund claimed" : "Contribution confirmed")}
        {reverted && "Transaction failed onchain"}
      </div>
      <a
        href={explorer.tx(hash)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[11.5px] text-dark-muted hover:text-white"
        data-testid="tx-link"
      >
        {shortenAddress(hash, 8)} <ExternalIcon size={12} /> <span className="font-sans">View on Elysium Explorer</span>
      </a>
    </div>
  );
}
