"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useAccount, useAccountEffect } from "wagmi";

/**
 * Clears private wallet state (watchlist, activity, positions) from the client cache when the
 * wallet disconnects or switches account, so nothing from one wallet is shown for another.
 * Reconnecting reloads it from the server.
 */
export function WalletLifecycle() {
  const queryClient = useQueryClient();
  const { address } = useAccount();
  const previous = useRef(address);

  useAccountEffect({
    onDisconnect() {
      queryClient.removeQueries({ queryKey: ["watchlist"] });
      queryClient.removeQueries({ queryKey: ["activity"] });
      queryClient.removeQueries({ queryKey: ["session"] });
    },
  });

  useEffect(() => {
    if (previous.current && address && previous.current !== address) {
      queryClient.removeQueries({ queryKey: ["watchlist", previous.current] });
      queryClient.removeQueries({ queryKey: ["activity", previous.current] });
      void queryClient.invalidateQueries({ queryKey: ["session"] });
    }
    previous.current = address;
  }, [address, queryClient]);

  return null;
}
