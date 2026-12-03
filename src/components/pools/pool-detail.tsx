"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useAccount } from "wagmi";
import { AssetLifecycle } from "@/components/market/editorial-sections";
import { MarketActivity } from "@/components/market/market-activity";
import { KeyValue, PoolProgress } from "@/components/market/primitives";
import { ArrowRight, ExternalIcon, LockIcon } from "@/components/ui/icons";
import { RISKS } from "@/content/copy";
import { cn } from "@/lib/cn";
import { explorer } from "@/lib/chains/elysium";
import { capitalize, formatDate, formatDateTime } from "@/lib/formatters";
import { poolFigures } from "@/lib/pools/figures";
import type { PoolStatus, PublicPool } from "@/lib/pools/types";
import { ContributionCard } from "./contribution-card";
import { PoolGallery } from "./pool-gallery";
import { StatusBadge, categoryLabel } from "./pool-visuals";
import { usePoolOnchain } from "./use-pool-onchain";
import { ElysiumMark } from "@/components/brand/elysium-mark";

const STAGE_FOR_STATUS: Record<PoolStatus, number> = {
  LOCKED: 1,
  UPCOMING: 1,
  LIVE: 3,
  FUNDED: 3,
  SETTLING: 4,
  ACTIVE: 4,
  EXITED: 5,
  CANCELLED: -1,
  EXPIRED: -1,
};

const TABS = ["Overview", "Asset", "Documents", "Activity", "Risk"] as const;
type Tab = (typeof TABS)[number];

/** Pool page: auction lot × market terminal. */
export function PoolDetail({ pool, eligibilityEnabled }: { pool: PublicPool; eligibilityEnabled: boolean }) {
  const { address } = useAccount();
  const chain = usePoolOnchain(pool, address);
  const { derived, snapshot } = chain;
  const f = poolFigures(pool, snapshot);
  useUnlockRefresh(pool.unlockAt);

  return (
    <>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(380px,0.9fr)] lg:gap-14">
        <PoolGallery media={pool.asset.media} locked={pool.locked} name={pool.asset.name} unlockAt={pool.unlockAt} />

        <div>
          <div className="eyebrow text-muted-strong">{pool.asset.brand}</div>
          <h1 className="mt-3 font-display text-[48px] leading-[0.95] tracking-[-0.02em] sm:text-[64px]">{pool.asset.name}</h1>
          <div className="mt-5 flex flex-wrap items-center gap-2 text-[11px] tracking-[0.14em] text-muted uppercase">
            <StatusBadge derived={derived} />
            <span aria-hidden>/</span>
            <span>{categoryLabel(pool.asset.category)}</span>
            <span aria-hidden>/</span>
            <span className="inline-flex items-center gap-1.5 text-elysium">
              <ElysiumMark size={12} />
              Elysium
            </span>
            {pool.asset.reference && (
              <>
                <span aria-hidden>/</span>
                <span>Ref. {pool.asset.reference}</span>
              </>
            )}
          </div>

          <dl className="mt-8 border-t border-line">
            <KeyValue label="Pool target" value={f.target} />
            <KeyValue
              label="Committed"
              value={
                f.committedPercent === "—" ? (
                  "—"
                ) : (
                  <span>
                    <span className="text-foreground">{f.committedPercent}</span>
                    <span className="ml-2 text-muted">{f.committedAmount}</span>
                  </span>
                )
              }
            />
            <KeyValue label="Minimum" value={f.minimum} />
            <KeyValue label="Participants" value={f.participants} />
            <KeyValue
              label={derived.status === "UPCOMING" ? "Opens" : "Closes"}
              value={snapshot ? formatDateTime(derived.status === "UPCOMING" ? snapshot.startTime : snapshot.endTime) : "—"}
            />
          </dl>
          <div className="mt-6">
            <PoolProgress bps={f.bps} label="Pool funding progress" size="lg" live={derived.status === "LIVE"} />
            <div className="terminal mt-2 flex justify-between text-muted">
              <span>{f.committedPercent === "—" ? "—" : `${f.committedPercent} COMMITTED`}</span>
              <span>TARGET {f.target}</span>
            </div>
          </div>

          <div className="mt-8">
            <ContributionCard pool={pool} chain={chain} eligibilityEnabled={eligibilityEnabled} compact />
          </div>
        </div>
      </div>

      <PoolTabs pool={pool} activeStage={STAGE_FOR_STATUS[derived.status]} snapshotPhase={snapshot?.phase} paused={snapshot?.paused} />

      <MobileStickyCta
        pool={pool}
        label={derived.status === "LIVE" && derived.acceptsContributions ? "Contribute" : "View pool"}
        percent={f.committedPercent}
      />
    </>
  );
}

function PoolTabs({
  pool,
  activeStage,
  snapshotPhase,
  paused,
}: {
  pool: PublicPool;
  activeStage: number;
  snapshotPhase?: string;
  paused?: boolean;
}) {
  const [tab, setTab] = useState<Tab>("Overview");
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = (i + (e.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length;
    setTab(TABS[next]);
    refs.current[next]?.focus();
  }

  return (
    <section className="mt-24">
      <div role="tablist" aria-label="Pool information" className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t, i) => (
          <button
            key={t}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            id={`${base}-${t}`}
            aria-selected={tab === t}
            aria-controls={`${base}-${t}-panel`}
            tabIndex={tab === t ? 0 : -1}
            onClick={() => setTab(t)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn("relative h-11 px-4 text-[13px] whitespace-nowrap transition-colors", tab === t ? "text-foreground" : "text-muted hover:text-foreground")}
          >
            {t}
            {tab === t && <span aria-hidden className="absolute inset-x-4 -bottom-px h-px bg-elysium" />}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${base}-${tab}-panel`} aria-labelledby={`${base}-${tab}`} className="pt-10">
        {tab === "Overview" && (
          <div className="grid gap-12 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <h2 className="eyebrow">Asset thesis</h2>
              <p className="mt-4 font-display text-[24px] leading-snug text-foreground-soft">
                {pool.locked ? pool.asset.teaser : pool.asset.description || pool.asset.teaser}
              </p>
              {pool.locked && (
                <p className="mt-4 flex items-center gap-2 text-[13px] text-muted">
                  <LockIcon size={13} /> The full thesis, terms and documents publish when this lot unlocks.
                </p>
              )}
              <h2 className="eyebrow mt-14">Pool lifecycle</h2>
              <div className="mt-8">
                {activeStage < 0 ? (
                  <p className="text-[13.5px] text-danger">This pool did not complete. Contributors can reclaim their contribution from the pool contract.</p>
                ) : (
                  <AssetLifecycle activeIndex={activeStage} compact />
                )}
              </div>
            </div>
            <OnchainPanel pool={pool} phase={snapshotPhase} paused={paused} />
          </div>
        )}
        {tab === "Asset" && <AssetTab pool={pool} />}
        {tab === "Documents" && <DocumentsTab pool={pool} />}
        {tab === "Activity" &&
          (pool.contractAddress ? (
            <MarketActivity slug={pool.slug} title="Pool activity" limit={20} className="max-w-2xl" />
          ) : (
            <Empty>Activity appears once the pool contract is live on Elysium.</Empty>
          ))}
        {tab === "Risk" && <RiskTab />}
      </div>
    </section>
  );
}

function OnchainPanel({ pool, phase, paused }: { pool: PublicPool; phase?: string; paused?: boolean }) {
  return (
    <aside className="panel self-start p-5">
      <h2 className="eyebrow">Onchain</h2>
      {pool.contractAddress ? (
        <dl className="mt-4">
          <KeyValue
            label="Contract"
            value={
              <a href={explorer.address(pool.contractAddress)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-[12px] hover:text-elysium">
                {pool.contractAddress.slice(0, 8)}…{pool.contractAddress.slice(-6)} <ExternalIcon size={11} />
              </a>
            }
          />
          <KeyValue label="State" value={phase ? `${phase}${paused ? " · paused" : ""}` : "—"} />
          <KeyValue label="Network" value="Elysium · 99901" />
          <KeyValue label="Settlement" value="HYPE" />
        </dl>
      ) : (
        <p className="mt-4 text-[13px] leading-relaxed text-muted">
          {pool.locked ? "Contract details publish when the lot unlocks." : "The pool contract has not been published yet. Nothing can be contributed until it is live on Elysium."}
        </p>
      )}
    </aside>
  );
}

function AssetTab({ pool }: { pool: PublicPool }) {
  if (pool.locked) return <Empty>Asset specification publishes when this lot unlocks.</Empty>;
  const rows: [string, ReactNode][] = [
    ["Brand", pool.asset.brand],
    ["Category", categoryLabel(pool.asset.category)],
    ["Type", pool.asset.type],
    ["Reference", pool.asset.reference ?? "—"],
    ["Condition", pool.asset.condition ?? "Condition report pending"],
    ["Provenance", pool.asset.provenance ?? "Published with the authentication report"],
    ["Imagery", pool.asset.media.some((m) => m.kind === "photo") ? "Photography" : "Studio illustration — photography publishes with the condition report"],
  ];
  return (
    <dl className="max-w-3xl border-t border-line">
      {rows.map(([k, v]) => (
        <div key={k} className="grid gap-1 border-b border-line py-4 sm:grid-cols-[200px_1fr]">
          <dt className="text-[11px] tracking-[0.14em] text-muted uppercase">{k}</dt>
          <dd className="text-[14px] text-foreground-soft">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const DOC_LABELS = {
  authentication: "Authentication report",
  condition: "Condition report",
  invoice: "Purchase invoice",
  custody: "Custody record",
  other: "Document",
} as const;

function DocumentsTab({ pool }: { pool: PublicPool }) {
  if (pool.locked) return <Empty>Documents publish when this lot unlocks.</Empty>;
  const required = ["authentication", "condition", "invoice", "custody"] as const;
  const rows = [
    ...required.map((type) => ({ type, doc: pool.documents.find((d) => d.documentType === type) })),
    ...pool.documents.filter((d) => d.documentType === "other").map((doc) => ({ type: "other" as const, doc })),
  ];
  return (
    <div className="grid gap-12 lg:grid-cols-[1.3fr_1fr]">
      <ul className="border-t border-line">
        {rows.map(({ type, doc }, i) => {
          const state = !doc
            ? { label: "Not provided", cls: "text-muted" }
            : doc.visibility === "public"
              ? { label: "Available", cls: "text-elysium" }
              : doc.visibility === "restricted"
                ? { label: "Restricted", cls: "text-muted-strong" }
                : { label: "Pending publication", cls: "text-luxury" };
          return (
            <li key={doc?.id ?? `${type}-${i}`} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-4">
              <div>
                <div className="font-display text-[20px]">{doc?.title ?? DOC_LABELS[type]}</div>
                {doc?.documentHash && <div className="terminal mt-1 break-all text-muted">HASH {doc.documentHash.slice(0, 22)}…</div>}
                {doc && <div className="mt-0.5 text-[11.5px] text-muted">Added {formatDate(doc.createdAt)}</div>}
              </div>
              <div className="flex items-center gap-4">
                <span className={cn("terminal uppercase", state.cls)}>{state.label}</span>
                {doc?.visibility === "public" && doc.url && (
                  <a href={doc.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[12.5px] hover:text-elysium">
                    Open <ExternalIcon size={12} />
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <aside className="panel self-start p-5">
        <h2 className="eyebrow">Custody</h2>
        {pool.custody.custodianName ? (
          <dl className="mt-4">
            <KeyValue label="Status" value={capitalize(pool.custody.status.replace("_", " "))} />
            <KeyValue label="Custodian" value={pool.custody.custodianName} />
            {pool.custody.custodyReference && <KeyValue label="Reference" value={<span className="font-mono text-[12px]">{pool.custody.custodyReference}</span>} />}
          </dl>
        ) : (
          <p className="mt-4 text-[13px] leading-relaxed text-muted">Custody details will be published before settlement.</p>
        )}
      </aside>
    </div>
  );
}

function RiskTab() {
  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_1fr]">
      <div>
        <h2 className="eyebrow">In plain terms</h2>
        <ul className="mt-4 space-y-2 font-display text-[22px] leading-snug text-foreground-soft">
          <li>Asset values can decrease.</li>
          <li>Liquidity is not guaranteed.</li>
          <li>Exit timing is not guaranteed.</li>
          <li>Nothing here is a guaranteed return.</li>
        </ul>
        <h2 className="eyebrow mt-12">Possible exit paths</h2>
        <p className="mt-4 max-w-lg text-[14px] leading-relaxed text-muted-strong">
          A future sale may occur under the pool terms. If a pool is cancelled, closes underfunded, or is not finalized before its settlement
          deadline, contributors reclaim their contribution directly from the contract.
        </p>
        <Link href="/risk" className="mt-6 inline-flex items-center gap-1.5 text-[13px] hover:text-elysium">
          Full risk disclosures <ArrowRight size={12} />
        </Link>
      </div>
      <ul className="border-t border-line">
        {RISKS.slice(0, 6).map((r) => (
          <li key={r.title} className="border-b border-line py-4">
            <h3 className="text-[13.5px] font-medium">{r.title}</h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{r.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="flex items-center gap-2 text-[13.5px] text-muted">{children}</p>;
}

/** Reveals locked metadata automatically once `unlockAt` passes — no redeploy needed. */
function useUnlockRefresh(unlockAt?: string) {
  const router = useRouter();
  useEffect(() => {
    if (!unlockAt) return;
    const ms = new Date(unlockAt).getTime() - Date.now();
    if (ms <= 0 || ms > 2_147_000_000) return;
    const timer = window.setTimeout(() => router.refresh(), ms + 1_000);
    return () => window.clearTimeout(timer);
  }, [unlockAt, router]);
}

function MobileStickyCta({ pool, label, percent }: { pool: PublicPool; label: string; percent: string }) {
  const [visible, setVisible] = useState(false);
  const observed = useRef(false);

  useEffect(() => {
    if (pool.locked || observed.current) return;
    const target = document.getElementById("contribute");
    if (!target) return;
    observed.current = true;
    const io = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting && entry.boundingClientRect.top > 0), {
      threshold: 0.05,
    });
    io.observe(target);
    return () => io.disconnect();
  }, [pool.locked]);

  if (pool.locked) return null;
  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t border-line bg-background/90 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur-xl transition-transform duration-300 lg:hidden",
        visible ? "translate-y-0" : "translate-y-full",
      )}
      aria-hidden={!visible}
    >
      <div className="mx-auto flex max-w-xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-[17px]">{pool.asset.name}</div>
          <div className="terminal text-muted">{percent === "—" ? "—" : `${percent} COMMITTED`}</div>
        </div>
        <button
          type="button"
          tabIndex={visible ? 0 : -1}
          onClick={() => {
            document.getElementById("contribute")?.scrollIntoView({ behavior: "smooth", block: "start" });
            window.setTimeout(() => document.querySelector<HTMLInputElement>("#contribute input")?.focus({ preventScroll: true }), 450);
          }}
          className="inline-flex h-11 items-center gap-1.5 rounded-full bg-ink px-5 text-[14px] font-medium text-on-ink"
        >
          {label} <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}
