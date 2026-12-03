"use client";

import Link from "next/link";
import { useState } from "react";
import { useBlock, useTransactionCount } from "wagmi";
import { AlertIcon, ArrowRight, ShieldIcon } from "@/components/ui/icons";
import { Chip, Notice, Skeleton } from "@/components/ui/primitives";
import { elysium } from "@/lib/chains/elysium";
import { formatDateTime, formatTokenAmount } from "@/lib/formatters";
import type { PublicPool } from "@/lib/pools/types";
import { EnableShieldDialog } from "./enable-shield-dialog";
import { usePoolTx } from "./use-pool-tx";
import { useShieldStates, type ShieldState } from "./use-shield";

/** Portfolio section: Quantum Shield status for every position of the connected wallet. */
export function ShieldPanel({ pools, address }: { pools: PublicPool[]; address: `0x${string}` }) {
  const { states, isLoading } = useShieldStates(pools, address);
  const txCount = useTransactionCount({ address, chainId: elysium.id });
  const [targets, setTargets] = useState<ShieldState[] | null>(null);
  const tx = usePoolTx();

  const positions = states.filter((s) => s.contribution > 0n);
  const unshielded = positions.filter((s) => !s.shielded);
  const exposed = (txCount.data ?? 0) > 0;
  // The contract compares against block.timestamp, so use the chain's clock, not the browser's.
  const latestBlock = useBlock({ chainId: elysium.id, query: { refetchInterval: 30_000 } });
  const now = latestBlock.data?.timestamp ?? 0n;

  return (
    <section id="quantum" aria-labelledby="quantum-h" className="scroll-mt-24">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="quantum-h" className="flex items-center gap-2.5 text-[20px] font-semibold">
          <span className="grid size-8 place-items-center rounded-xl bg-elevated text-elysium">
            <ShieldIcon size={17} />
          </span>
          Quantum Shield
        </h2>
        <Link href="/quantum" className="inline-flex items-center gap-1 text-[13px] font-medium underline-offset-2 hover:underline">
          How it works · Recovery console <ArrowRight size={13} />
        </Link>
      </div>

      <div className="on-dark mt-4 overflow-hidden rounded-[24px] bg-elevated p-5 text-white sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-[14px] leading-relaxed text-dark-muted">
              Protect your pool positions with a book of hash-based (WOTS+) post-quantum keys. If this wallet&apos;s key is ever broken, a
              shielded position still can&apos;t be refunded or moved without your offline recovery kit.
            </p>
            {txCount.data !== undefined && (
              <p className="mt-3 flex items-start gap-2 text-[12.5px] text-dark-muted" data-testid="exposure">
                <AlertIcon size={14} className="mt-0.5 shrink-0 text-[#f3c35b]" />
                {exposed
                  ? "This wallet has sent transactions, so its public key is visible onchain. That is the case a future quantum attacker would target."
                  : "This wallet hasn't sent a transaction on Elysium yet, so its public key isn't visible here."}
              </p>
            )}
          </div>
          {unshielded.length > 0 && (
            <button
              type="button"
              onClick={() => setTargets(unshielded)}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-elysium px-4 text-[13.5px] font-semibold text-dark"
            >
              <ShieldIcon size={15} /> Shield {unshielded.length === 1 ? "position" : `all ${unshielded.length}`}
            </button>
          )}
        </div>

        <div className="mt-5">
          {isLoading ? (
            <Skeleton className="h-14 w-full rounded-2xl" />
          ) : positions.length === 0 ? (
            <p className="text-[13.5px] text-dark-muted">No positions to shield yet. Positions you hold appear here.</p>
          ) : (
            <ul className="space-y-2" data-testid="shield-list">
              {positions.map((s) => {
                const pending = s.unshieldAt > 0n;
                const ready = pending && now > 0n && s.unshieldAt <= now;
                return (
                  <li key={s.pool.id} className="rounded-2xl border border-dark-line bg-white/[0.03] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-[14.5px] font-medium">{s.pool.asset.name}</div>
                        <div className="tabular text-[12.5px] text-dark-muted">
                          {formatTokenAmount(s.contribution, 18)} HYPE
                          {s.shielded && (
                            <span data-testid="shield-keys-left">
                              {" · "}
                              {s.keysLeft} of {2 ** s.height} one-time keys left
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {s.shielded ? (
                          <Chip tone="mint">
                            <ShieldIcon size={11} strokeWidth={2.2} /> Shielded
                          </Chip>
                        ) : (
                          <Chip tone="muted">Not shielded</Chip>
                        )}
                        {!s.shielded && (
                          <button
                            type="button"
                            onClick={() => setTargets([s])}
                            className="h-8 rounded-full border border-dark-line px-3 text-[12.5px] font-medium hover:bg-white/[0.06]"
                          >
                            Enable
                          </button>
                        )}
                        {s.shielded && (
                          <Link
                            href={`/quantum?account=${address}&pool=${s.pool.slug}`}
                            className="h-8 rounded-full border border-dark-line px-3 text-[12.5px] leading-8 font-medium hover:bg-white/[0.06]"
                          >
                            Use recovery kit
                          </Link>
                        )}
                      </div>
                    </div>
                    {s.shielded && s.keysLeft <= 4 && (
                      <Notice tone="warn" className="mt-3">
                        {s.keysLeft === 0
                          ? "This key book is used up. Request an unshield and register a new kit."
                          : `Only ${s.keysLeft} one-time ${s.keysLeft === 1 ? "key is" : "keys are"} left in this book. `}
                        {s.keysLeft > 0 && (
                          <Link href={`/quantum?account=${address}&pool=${s.pool.slug}`} className="underline">
                            Rotate to a fresh book with your kit
                          </Link>
                        )}
                      </Notice>
                    )}
                    {pending && (
                      <Notice tone="warn" className="mt-3">
                        An unshield was requested from this wallet. It can complete {ready ? "now" : `after ${formatDateTime(s.unshieldAt)}`}.
                        If you didn&apos;t request it, veto it with your recovery kit on the{" "}
                        <Link href={`/quantum?account=${address}&pool=${s.pool.slug}`} className="underline">
                          recovery console
                        </Link>
                        .
                      </Notice>
                    )}
                    {s.shielded && (
                      <div className="mt-3 flex flex-wrap gap-3 text-[12px] text-dark-muted">
                        {!pending ? (
                          <button
                            type="button"
                            className="underline-offset-2 hover:text-white hover:underline"
                            onClick={() => void tx.send(s.contract, "requestUnshield", [])}
                          >
                            Lost your kit? Request unshield (7-day delay)
                          </button>
                        ) : ready ? (
                          <button
                            type="button"
                            className="underline-offset-2 hover:text-white hover:underline"
                            onClick={() => void tx.send(s.contract, "completeUnshield", [])}
                          >
                            Complete unshield
                          </button>
                        ) : null}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {tx.state.status === "error" && <p className="mt-3 text-[12.5px] text-[#f6b3ab]">{tx.state.error}</p>}
        </div>
      </div>

      {targets && <EnableShieldDialog open onClose={() => setTargets(null)} targets={targets} />}
    </section>
  );
}
