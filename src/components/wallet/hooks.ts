"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { getAddress, type Address } from "viem";
import { createSiweMessage } from "viem/siwe";
import { useAccount, useBalance, useSignMessage, useSwitchChain } from "wagmi";
import { elysium, elysiumAddChainParameters } from "@/lib/chains/elysium";
import { humanizeWalletError } from "@/lib/wallet/errors";

/* ── Network ──────────────────────────────────────────────────────────────── */

export function useElysiumNetwork() {
  const { chainId, isConnected, connector } = useAccount();
  const { switchChainAsync, isPending } = useSwitchChain();
  const isWrongNetwork = isConnected && chainId !== elysium.id;

  const switchToElysium = useCallback(async () => {
    try {
      await switchChainAsync({
        chainId: elysium.id,
        addEthereumChainParameter: {
          chainName: elysiumAddChainParameters.chainName,
          nativeCurrency: elysiumAddChainParameters.nativeCurrency,
          rpcUrls: [...elysiumAddChainParameters.rpcUrls],
          blockExplorerUrls: [...elysiumAddChainParameters.blockExplorerUrls],
        },
      });
      return { ok: true as const };
    } catch (error) {
      const message = humanizeWalletError(error, "Could not switch network.");
      if (/rejected/i.test(message)) return { ok: false as const, error: message };
      // Some wallets report an unknown chain with non-standard codes: add it explicitly, then retry.
      try {
        const provider = (await connector?.getProvider()) as
          | { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> }
          | undefined;
        if (!provider) throw error;
        await provider.request({ method: "wallet_addEthereumChain", params: [elysiumAddChainParameters] });
        await switchChainAsync({ chainId: elysium.id });
        return { ok: true as const };
      } catch (inner) {
        return { ok: false as const, error: humanizeWalletError(inner, "Could not switch to Elysium.") };
      }
    }
  }, [switchChainAsync, connector]);

  return { isWrongNetwork, switchToElysium, isSwitching: isPending, chainId };
}

/* ── Balance ──────────────────────────────────────────────────────────────── */

export function useHypeBalance(address?: Address) {
  return useBalance({
    address,
    chainId: elysium.id,
    query: { enabled: Boolean(address), refetchInterval: 20_000 },
  });
}

/* ── Price ────────────────────────────────────────────────────────────────── */

export function useHypePrice() {
  return useQuery({
    queryKey: ["hype-price"],
    queryFn: async () => {
      const res = await fetch("/api/price/hype");
      if (!res.ok) return null;
      const body = (await res.json()) as { price: { usd: number; updatedAt: number } | null };
      return body.price;
    },
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: false,
  });
}

/* ── Wallet session (Sign-In With Ethereum) ───────────────────────────────── */

interface SessionResponse {
  address: Address | null;
  isAdmin: boolean;
  expiresAt: number | null;
  sessionsEnabled: boolean;
}

export function useWalletSession() {
  const { address } = useAccount();
  const queryClient = useQueryClient();
  const { signMessageAsync } = useSignMessage();

  const session = useQuery({
    queryKey: ["session"],
    queryFn: async (): Promise<SessionResponse> => {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) throw new Error("Session unavailable");
      return res.json();
    },
    staleTime: 30_000,
  });

  const signIn = useMutation({
    mutationFn: async () => {
      if (!address) throw new Error("Connect your wallet first.");
      const nonceRes = await fetch("/api/auth/nonce", { cache: "no-store" });
      if (!nonceRes.ok) throw new Error("Sign-in is unavailable right now.");
      const { nonce } = (await nonceRes.json()) as { nonce: string };
      const message = createSiweMessage({
        domain: window.location.host,
        address: getAddress(address),
        statement: "Sign in to Oasis. This request does not trigger a transaction or cost gas.",
        uri: window.location.origin,
        version: "1",
        chainId: elysium.id,
        nonce,
        issuedAt: new Date(),
        expirationTime: new Date(Date.now() + 10 * 60_000),
      });
      const signature = await signMessageAsync({ message });
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, signature }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? "Signature could not be verified.");
      return body;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["session"] });
      await queryClient.invalidateQueries({ queryKey: ["watchlist"] });
    },
  });

  const signedIn = Boolean(address && session.data?.address && session.data.address === getAddress(address));

  return {
    session: session.data,
    isLoading: session.isLoading,
    signedIn,
    isAdmin: signedIn && Boolean(session.data?.isAdmin),
    sessionsEnabled: session.data?.sessionsEnabled ?? true,
    signIn: signIn.mutateAsync,
    isSigningIn: signIn.isPending,
    signInError: signIn.error ? humanizeWalletError(signIn.error, signIn.error.message) : null,
  };
}

/* ── Watchlist (persisted per wallet) ─────────────────────────────────────── */

type WatchlistState = { poolIds: string[]; status: "ok" | "auth_required" | "unavailable" };

export function useWatchlist() {
  const { address } = useAccount();
  const queryClient = useQueryClient();
  const { signedIn, signIn, isSigningIn } = useWalletSession();

  const query = useQuery({
    queryKey: ["watchlist", address],
    enabled: Boolean(address),
    queryFn: async (): Promise<WatchlistState> => {
      const res = await fetch(`/api/watchlist?wallet=${address}`, { cache: "no-store" });
      if (res.status === 401) return { poolIds: [], status: "auth_required" };
      if (res.status === 503) return { poolIds: [], status: "unavailable" };
      if (!res.ok) throw new Error("Could not load watchlist.");
      const body = (await res.json()) as { poolIds: string[] };
      return { poolIds: body.poolIds, status: "ok" };
    },
  });

  const mutation = useMutation({
    mutationFn: async ({ poolId, watching }: { poolId: string; watching: boolean }) => {
      if (!address) throw new Error("Connect your wallet to use the watchlist.");
      if (!signedIn) await signIn();
      const res = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet: address, poolId, watching }),
      });
      const body = (await res.json().catch(() => ({}))) as { poolIds?: string[]; error?: string };
      if (!res.ok) throw new Error(body.error ?? "Could not update watchlist.");
      return body.poolIds ?? [];
    },
    onSuccess: (poolIds) => {
      queryClient.setQueryData<WatchlistState>(["watchlist", address], { poolIds, status: "ok" });
      void queryClient.invalidateQueries({ queryKey: ["activity", address] });
    },
  });

  return {
    poolIds: new Set(query.data?.poolIds ?? []),
    status: query.data?.status ?? (address ? "ok" : "auth_required"),
    isLoading: query.isLoading,
    toggle: (poolId: string, watching: boolean) => mutation.mutateAsync({ poolId, watching }),
    isUpdating: mutation.isPending || isSigningIn,
    error: mutation.error ? humanizeWalletError(mutation.error, mutation.error.message) : null,
  };
}
