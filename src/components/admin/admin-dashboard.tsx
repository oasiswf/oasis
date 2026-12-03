"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState, useSyncExternalStore } from "react";
import { useForm } from "react-hook-form";
import { formatUnits } from "viem";
import { useAccount } from "wagmi";
import { Button } from "@/components/ui/button";
import { ExternalIcon } from "@/components/ui/icons";
import { Chip, Notice, Skeleton } from "@/components/ui/primitives";
import { useWalletSession } from "@/components/wallet/hooks";
import { useConnectModal } from "@/components/wallet/wallet-modal";
import { cn } from "@/lib/cn";
import { explorer } from "@/lib/chains/elysium";
import { formatTokenAmount, shortenAddress } from "@/lib/formatters";
import { fundingPercent } from "@/lib/pools/math";
import {
  CATEGORIES,
  CUSTODY_STATUSES,
  DOCUMENT_TYPES,
  DOCUMENT_VISIBILITIES,
  EDITORIAL_STATUSES,
  type PoolRecord,
} from "@/lib/pools/types";

const useMounted = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string; issues?: { path: string; message: string }[] };
  if (!res.ok) {
    const detail = body.issues?.map((i) => `${i.path}: ${i.message}`).join(" · ");
    throw new Error(detail ? `${body.error} ${detail}` : body.error ?? "Request failed");
  }
  return body;
}

export function AdminDashboard() {
  const mounted = useMounted();
  const { isConnected } = useAccount();
  const { openConnect } = useConnectModal();
  const { signedIn, isAdmin, signIn, isSigningIn, signInError, isLoading, sessionsEnabled } = useWalletSession();

  if (!mounted || isLoading) return <Skeleton className="mt-10 h-40 w-full rounded-3xl" />;

  if (!isConnected) {
    return (
      <Gate title="Connect an admin wallet" body="The admin area is restricted to allowlisted wallets.">
        <Button onClick={openConnect} variant="dark">
          Connect Wallet
        </Button>
      </Gate>
    );
  }
  if (!sessionsEnabled) {
    return <Gate title="Sessions not configured" body="Set SESSION_SECRET on the server to enable wallet sign-in." />;
  }
  if (!signedIn) {
    return (
      <Gate title="Sign in with your wallet" body="Sign a one-time message (no gas) to prove you control this wallet.">
        <Button onClick={() => void signIn().catch(() => undefined)} disabled={isSigningIn} variant="dark">
          {isSigningIn ? "Check your wallet…" : "Sign in"}
        </Button>
        {signInError && <p className="mt-3 text-[13px] text-danger">{signInError}</p>}
      </Gate>
    );
  }
  if (!isAdmin) {
    return <Gate title="Not authorised" body="This wallet is not on the ADMIN_WALLETS allowlist." />;
  }
  return <AdminConsole />;
}

function Gate({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="card mt-10 max-w-lg p-8">
      <h2 className="font-display text-[26px]">{title}</h2>
      <p className="mt-2 text-[14px] text-muted-strong">{body}</p>
      {children && <div className="mt-6">{children}</div>}
    </div>
  );
}

type Overview = {
  pools: {
    id: string;
    slug: string;
    name: string;
    contractAddress: string | null;
    editorialStatus: string;
    onchain: Record<string, string | boolean> | null;
    onchainError: string | null;
    watchers: number;
    indexedEvents: number;
    contributors: { wallet: string; amount: string }[];
  }[];
  store: { kind: string; writable: boolean };
};

function AdminConsole() {
  const [tab, setTab] = useState<"overview" | "pools">("overview");
  const [editing, setEditing] = useState<PoolRecord | "new" | null>(null);

  const pools = useQuery({
    queryKey: ["admin", "pools"],
    queryFn: () => api<{ pools: PoolRecord[]; store: { kind: string; writable: boolean } }>("/api/admin/pools"),
  });

  return (
    <div className="mt-8">
      {pools.data && !pools.data.store.writable && (
        <Notice tone="warn" className="mb-6">
          Read-only catalog: no database is configured. Set Supabase credentials to edit pools, publish documents and run the
          indexer.
        </Notice>
      )}
      {pools.data?.store.kind === "local" && (
        <Notice className="mb-6">Local development store (.data/oasis-local.json). Use Supabase in production.</Notice>
      )}
      <div role="tablist" className="flex gap-1.5">
        {(["overview", "pools"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => {
              setTab(t);
              setEditing(null);
            }}
            className={cn("h-9 rounded-full px-4 text-[13px] font-medium capitalize", tab === t ? "bg-ink text-on-ink" : "bg-white/[0.05]")}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {tab === "overview" ? (
          <OverviewTab />
        ) : editing ? (
          <PoolEditor pool={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
        ) : (
          <PoolsTab pools={pools.data?.pools} loading={pools.isLoading} error={pools.error?.message} onEdit={setEditing} />
        )}
      </div>
    </div>
  );
}

function OverviewTab() {
  const overview = useQuery({ queryKey: ["admin", "overview"], queryFn: () => api<Overview>("/api/admin/overview") });
  const [open, setOpen] = useState<string | null>(null);
  if (overview.isLoading) return <Skeleton className="h-48 w-full rounded-3xl" />;
  if (overview.error) return <Notice tone="danger">{overview.error.message}</Notice>;
  return (
    <div className="overflow-x-auto rounded-[22px] border border-line bg-surface">
      <table className="w-full min-w-[820px] text-left text-[13px]">
        <thead className="border-b border-line text-[11px] tracking-[0.1em] text-muted uppercase">
          <tr>
            {["Pool", "Editorial", "Contract", "Chain phase", "Committed", "Contributors", "Watchers", "Indexed"].map((h) => (
              <th key={h} className="px-4 py-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {overview.data?.pools.map((p) => {
            const total = p.onchain ? BigInt(String(p.onchain.totalContributed)) : null;
            const target = p.onchain ? BigInt(String(p.onchain.poolTarget)) : null;
            return (
              <Fragment key={p.id}>
                <tr>
                  <td className="px-4 py-3 font-medium">{p.name}</td>
                  <td className="px-4 py-3">
                    <Chip tone="outline">{p.editorialStatus}</Chip>
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px]">
                    {p.contractAddress ? (
                      <a href={explorer.address(p.contractAddress)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
                        {shortenAddress(p.contractAddress)} <ExternalIcon size={11} />
                      </a>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">{p.onchain ? String(p.onchain.phase) + (p.onchain.paused ? " · paused" : "") : p.onchainError ?? "—"}</td>
                  <td className="tabular px-4 py-3">
                    {total !== null && target !== null ? `${formatTokenAmount(total, 18)} / ${formatTokenAmount(target, 18)} HYPE (${fundingPercent(total, target)}%)` : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {p.contributors.length > 0 ? (
                      <button className="underline" onClick={() => setOpen(open === p.id ? null : p.id)}>
                        {p.contributors.length} wallets
                      </button>
                    ) : (
                      "0"
                    )}
                  </td>
                  <td className="tabular px-4 py-3">{p.watchers}</td>
                  <td className="tabular px-4 py-3">{p.indexedEvents}</td>
                </tr>
                {open === p.id && (
                  <tr>
                    <td colSpan={8} className="bg-surface-2 px-4 py-3">
                      <ul className="grid gap-1 sm:grid-cols-2">
                        {p.contributors.map((c) => (
                          <li key={c.wallet} className="flex justify-between font-mono text-[12px]">
                            <span>{c.wallet}</span>
                            <span>{formatTokenAmount(BigInt(c.amount), 18)} HYPE</span>
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-line px-4 py-3 text-[12px] text-muted">
        Onchain values are read live from Elysium and cannot be edited here. Contributor lists come from indexed events.
      </p>
    </div>
  );
}

function PoolsTab({
  pools,
  loading,
  error,
  onEdit,
}: {
  pools?: PoolRecord[];
  loading: boolean;
  error?: string;
  onEdit: (p: PoolRecord | "new") => void;
}) {
  if (loading) return <Skeleton className="h-48 w-full rounded-3xl" />;
  if (error) return <Notice tone="danger">{error}</Notice>;
  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button variant="dark" size="sm" onClick={() => onEdit("new")}>
          New pool
        </Button>
      </div>
      <ul className="space-y-2">
        {pools?.map((p) => (
          <li key={p.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <div className="font-medium">{p.asset.name}</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Chip tone="outline">{p.editorialStatus}</Chip>
                {p.published ? <Chip tone="mint">Published</Chip> : <Chip tone="muted">Draft</Chip>}
                {p.featured && <Chip tone="dark">Featured</Chip>}
                {p.contractAddress ? <Chip tone="neutral">Contract attached</Chip> : <Chip tone="warn">No contract</Chip>}
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => onEdit(p)}>
              Edit
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const toLocalInput = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60_000).toISOString().slice(0, 16);
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : "");
const weiToHype = (v?: string) => (v ? formatUnits(BigInt(v), 18) : "");

type FormValues = {
  slug: string;
  name: string;
  brand: string;
  category: string;
  type: string;
  reference: string;
  teaser: string;
  description: string;
  condition: string;
  provenance: string;
  editorialStatus: string;
  published: boolean;
  featured: boolean;
  sortOrder: number;
  contractAddress: string;
  deploymentBlock: string;
  targetAmount: string;
  minimumContribution: string;
  maxContribution: string;
  startTime: string;
  endTime: string;
  unlockAt: string;
  custodyStatus: string;
  custodianName: string;
  custodyReference: string;
};

function PoolEditor({ pool, onDone }: { pool: PoolRecord | null; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const form = useForm<FormValues>({
    defaultValues: {
      slug: pool?.slug ?? "",
      name: pool?.asset.name ?? "",
      brand: pool?.asset.brand ?? "",
      category: pool?.asset.category ?? "watches",
      type: pool?.asset.type ?? "",
      reference: pool?.asset.reference ?? "",
      teaser: pool?.asset.teaser ?? "",
      description: pool?.asset.description ?? "",
      condition: pool?.asset.condition ?? "",
      provenance: pool?.asset.provenance ?? "",
      editorialStatus: pool?.editorialStatus ?? "LOCKED",
      published: pool?.published ?? false,
      featured: pool?.featured ?? false,
      sortOrder: pool?.sortOrder ?? 100,
      contractAddress: pool?.contractAddress ?? "",
      deploymentBlock: pool?.deploymentBlock ?? "",
      targetAmount: weiToHype(pool?.targetAmount),
      minimumContribution: weiToHype(pool?.minimumContribution),
      maxContribution: weiToHype(pool?.maxContribution),
      startTime: toLocalInput(pool?.startTime),
      endTime: toLocalInput(pool?.endTime),
      unlockAt: toLocalInput(pool?.unlockAt),
      custodyStatus: pool?.custody.status ?? "pending",
      custodianName: pool?.custody.custodianName ?? "",
      custodyReference: pool?.custody.custodyReference ?? "",
    },
  });

  const save = useMutation({
    mutationFn: (v: FormValues) =>
      api<{ pool: PoolRecord }>("/api/admin/pools", {
        method: "POST",
        body: JSON.stringify({
          id: pool?.id,
          slug: v.slug,
          published: v.published,
          featured: v.featured,
          sortOrder: Number(v.sortOrder),
          editorialStatus: v.editorialStatus,
          contractAddress: v.contractAddress || undefined,
          deploymentBlock: v.deploymentBlock || undefined,
          targetAmount: v.targetAmount || undefined,
          minimumContribution: v.minimumContribution || undefined,
          maxContribution: v.maxContribution || undefined,
          startTime: fromLocalInput(v.startTime) || undefined,
          endTime: fromLocalInput(v.endTime) || undefined,
          unlockAt: fromLocalInput(v.unlockAt) || undefined,
          custody: { status: v.custodyStatus, custodianName: v.custodianName, custodyReference: v.custodyReference },
          asset: {
            id: pool?.asset.id,
            name: v.name,
            brand: v.brand,
            category: v.category,
            type: v.type,
            reference: v.reference,
            teaser: v.teaser,
            description: v.description,
            condition: v.condition,
            provenance: v.provenance,
          },
        }),
      }),
    onSuccess: () => {
      setMessage({ tone: "success", text: "Saved." });
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (e) => setMessage({ tone: "danger", text: e.message }),
  });

  const r = form.register;
  const input = "mt-1 h-10 w-full rounded-xl border border-line bg-surface-2 px-3 text-[14px] focus:border-foreground/40 focus:outline-none";
  const area = "mt-1 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-[14px] focus:border-foreground/40 focus:outline-none";
  const lbl = "block text-[12px] font-medium text-muted-strong";

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-[26px]">{pool ? `Edit ${pool.asset.name}` : "New pool"}</h2>
        <Button variant="ghost" size="sm" onClick={onDone}>
          ← Back
        </Button>
      </div>
      <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="card space-y-8 p-6">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-[15px] font-semibold">Asset</legend>
          <label className={lbl}>Slug<input className={input} {...r("slug", { required: true })} disabled={Boolean(pool)} /></label>
          <label className={lbl}>Name<input className={input} {...r("name", { required: true })} /></label>
          <label className={lbl}>Brand<input className={input} {...r("brand", { required: true })} /></label>
          <label className={lbl}>
            Category
            <select className={input} {...r("category")}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className={lbl}>Type<input className={input} {...r("type", { required: true })} /></label>
          <label className={lbl}>Reference<input className={input} {...r("reference")} /></label>
          <label className={cn(lbl, "sm:col-span-2")}>Teaser (shown while locked)<input className={input} {...r("teaser")} maxLength={280} /></label>
          <label className={cn(lbl, "sm:col-span-2")}>Description<textarea rows={4} className={area} {...r("description")} /></label>
          <label className={lbl}>Condition<textarea rows={2} className={area} {...r("condition")} /></label>
          <label className={lbl}>Provenance<textarea rows={2} className={area} {...r("provenance")} /></label>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-3">
          <legend className="mb-2 text-[15px] font-semibold">Publishing</legend>
          <label className={lbl}>
            Editorial status
            <select className={input} {...r("editorialStatus")}>
              {EDITORIAL_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className={lbl}>Unlock at (local time)<input type="datetime-local" className={input} {...r("unlockAt")} /></label>
          <label className={lbl}>Sort order<input type="number" className={input} {...r("sortOrder")} /></label>
          <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" {...r("published")} /> Published</label>
          <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" {...r("featured")} /> Featured</label>
          <p className="text-[12px] text-muted sm:col-span-3">
            LIVE / FUNDED require an attached contract. SETTLING / ACTIVE / EXITED require the contract to be finalized.
            Chain state always overrides editorial status.
          </p>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-3">
          <legend className="mb-2 text-[15px] font-semibold">Contract (Elysium)</legend>
          <label className={cn(lbl, "sm:col-span-2")}>Pool contract address<input className={cn(input, "font-mono")} placeholder="0x…" {...r("contractAddress")} /></label>
          <label className={lbl}>Deployment block<input className={input} inputMode="numeric" {...r("deploymentBlock")} /></label>
          <label className={lbl}>Planned target (HYPE)<input className={input} inputMode="decimal" {...r("targetAmount")} /></label>
          <label className={lbl}>Planned minimum (HYPE)<input className={input} inputMode="decimal" {...r("minimumContribution")} /></label>
          <label className={lbl}>Planned wallet cap (HYPE)<input className={input} inputMode="decimal" {...r("maxContribution")} /></label>
          <label className={lbl}>Planned start<input type="datetime-local" className={input} {...r("startTime")} /></label>
          <label className={lbl}>Planned end<input type="datetime-local" className={input} {...r("endTime")} /></label>
          <p className="text-[12px] text-muted sm:col-span-3">
            The contract is verified on save (code exists and assetId = keccak256(slug)). Once attached, the contract&apos;s
            target, minimum and window are what users see.
          </p>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-3">
          <legend className="mb-2 text-[15px] font-semibold">Custody</legend>
          <label className={lbl}>
            Status
            <select className={input} {...r("custodyStatus")}>
              {CUSTODY_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className={lbl}>Custodian name<input className={input} {...r("custodianName")} /></label>
          <label className={lbl}>Custody reference<input className={input} {...r("custodyReference")} /></label>
        </fieldset>

        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        <Button type="submit" variant="dark" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save pool"}
        </Button>
      </form>

      {pool && <MediaManager pool={pool} />}
      {pool && <DocumentManager pool={pool} />}
    </div>
  );
}

function MediaManager({ pool }: { pool: PoolRecord }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function upload(form: HTMLFormElement) {
    setError(null);
    setBusy(true);
    try {
      const data = new FormData(form);
      data.set("assetId", pool.asset.id);
      const res = await fetch("/api/admin/media", { method: "POST", body: data });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? "Upload failed");
      form.reset();
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    await api("/api/admin/media", { method: "DELETE", body: JSON.stringify({ id }) }).catch((e: Error) => setError(e.message));
    await queryClient.invalidateQueries({ queryKey: ["admin"] });
  }

  return (
    <section className="card p-6">
      <h3 className="text-[16px] font-semibold">Images</h3>
      <ul className="mt-4 grid gap-3 sm:grid-cols-3">
        {pool.asset.media.map((m) => (
          <li key={m.id} className="rounded-2xl border border-line p-3 text-[12px]">
            {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of arbitrary uploaded media */}
            <img src={m.url} alt={m.alt} className="aspect-square w-full rounded-xl object-cover" />
            <div className="mt-2 flex items-center justify-between">
              <span>{m.kind}</span>
              <button className="text-danger" onClick={() => void remove(m.id)}>
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
      <form
        className="mt-5 grid gap-3 sm:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          void upload(e.currentTarget);
        }}
      >
        <input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/avif" required className="text-[13px] sm:col-span-2" />
        <input name="alt" placeholder="Alt text" className="h-10 rounded-xl border border-line px-3 text-[13px]" />
        <select name="kind" className="h-10 rounded-xl border border-line px-3 text-[13px]" defaultValue="photo">
          <option value="photo">photo</option>
          <option value="illustration">illustration</option>
        </select>
        <input type="hidden" name="sortOrder" value={pool.asset.media.length + 1} />
        <Button type="submit" variant="outline" size="sm" disabled={busy}>
          {busy ? "Uploading…" : "Upload image"}
        </Button>
      </form>
      {error && <Notice tone="danger" className="mt-3">{error}</Notice>}
    </section>
  );
}

function DocumentManager({ pool }: { pool: PoolRecord }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm({
    defaultValues: { documentType: "authentication", title: "", url: "", documentHash: "", visibility: "pending" },
  });

  const add = useMutation({
    mutationFn: (v: Record<string, string>) => api("/api/admin/documents", { method: "POST", body: JSON.stringify({ ...v, poolId: pool.id }) }),
    onSuccess: () => {
      form.reset();
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (e) => setError(e.message),
  });

  return (
    <section className="card p-6">
      <h3 className="text-[16px] font-semibold">Documents</h3>
      <ul className="mt-3 divide-y divide-line text-[13px]">
        {pool.documents.length === 0 && <li className="py-2 text-muted">No documents yet.</li>}
        {pool.documents.map((d) => (
          <li key={d.id} className="flex items-center justify-between py-2">
            <span>
              {d.title} <span className="text-muted">· {d.documentType} · {d.visibility}</span>
            </span>
            <button
              className="text-danger"
              onClick={() =>
                void api("/api/admin/documents", { method: "DELETE", body: JSON.stringify({ id: d.id }) }).then(() =>
                  queryClient.invalidateQueries({ queryKey: ["admin"] }),
                )
              }
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={form.handleSubmit((v) => add.mutate(v))} className="mt-4 grid gap-3 sm:grid-cols-3">
        <select className="h-10 rounded-xl border border-line px-3 text-[13px]" {...form.register("documentType")}>
          {DOCUMENT_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        <input className="h-10 rounded-xl border border-line px-3 text-[13px]" placeholder="Title" {...form.register("title", { required: true })} />
        <select className="h-10 rounded-xl border border-line px-3 text-[13px]" {...form.register("visibility")}>
          {DOCUMENT_VISIBILITIES.map((t) => <option key={t}>{t}</option>)}
        </select>
        <input className="h-10 rounded-xl border border-line px-3 text-[13px] sm:col-span-2" placeholder="https:// or ipfs:// URL (required if public)" {...form.register("url")} />
        <input className="h-10 rounded-xl border border-line px-3 font-mono text-[12px]" placeholder="File hash (0x…64 hex)" {...form.register("documentHash")} />
        <Button type="submit" variant="outline" size="sm" disabled={add.isPending}>
          Publish document
        </Button>
      </form>
      {error && <Notice tone="danger" className="mt-3">{error}</Notice>}
    </section>
  );
}
