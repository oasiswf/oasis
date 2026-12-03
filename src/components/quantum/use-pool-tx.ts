"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { Address, Hash } from "viem";
import { useAccount, useConfig, useWriteContract } from "wagmi";
import { simulateContract, waitForTransactionReceipt } from "wagmi/actions";
import { elysium } from "@/lib/chains/elysium";
import { oasisPoolAbi } from "@/lib/contracts";
import { humanizeWalletError } from "@/lib/wallet/errors";

export type PoolTxState =
  | { status: "idle" }
  | { status: "wallet" }
  | { status: "pending"; hash: Hash }
  | { status: "success"; hash: Hash }
  | { status: "error"; error: string; hash?: Hash };

/** simulate → wallet confirmation → receipt, for any OasisPool write. */
export function usePoolTx() {
  const config = useConfig();
  const queryClient = useQueryClient();
  const { address } = useAccount();
  const { writeContractAsync } = useWriteContract();
  const [state, setState] = useState<PoolTxState>({ status: "idle" });

  const send = useCallback(
    async (pool: Address, functionName: string, args: readonly unknown[]): Promise<boolean> => {
      let hash: Hash | undefined;
      setState({ status: "wallet" });
      try {
        const { request } = await simulateContract(config, {
          address: pool,
          abi: oasisPoolAbi,
          functionName,
          args,
          account: address,
          chainId: elysium.id,
        } as never);
        hash = await writeContractAsync(request as never);
        setState({ status: "pending", hash });
        const receipt = await waitForTransactionReceipt(config, { hash, chainId: elysium.id });
        if (receipt.status !== "success") throw new Error("Transaction failed.");
        setState({ status: "success", hash });
        void queryClient.invalidateQueries();
        return true;
      } catch (error) {
        setState({ status: "error", error: humanizeWalletError(error), hash });
        return false;
      }
    },
    [config, address, writeContractAsync, queryClient],
  );

  return { state, send, reset: () => setState({ status: "idle" }) };
}
