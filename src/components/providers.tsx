"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useState, type ReactNode } from "react";
import { WagmiProvider } from "wagmi";
import { wagmiConfig } from "@/lib/wallet/config";
import { WalletModalProvider } from "@/components/wallet/wallet-modal";
import { WalletLifecycle } from "@/components/wallet/wallet-lifecycle";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 10_000, refetchOnWindowFocus: true, retry: 1 },
        },
      }),
  );

  return (
    <WagmiProvider config={wagmiConfig} reconnectOnMount>
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user">
          <WalletModalProvider>
            <WalletLifecycle />
            {children}
          </WalletModalProvider>
        </MotionConfig>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
