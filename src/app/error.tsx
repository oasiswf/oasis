"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") console.error(error);
  }, [error]);
  return (
    <div className="container-oasis grid min-h-[60vh] place-items-center py-20 text-center">
      <div>
        <div className="eyebrow">Something went wrong</div>
        <h1 className="mt-3 font-display text-[40px]">We couldn&apos;t load this page</h1>
        <p className="mt-2 text-muted-strong">Please try again. If it persists, the network may be temporarily unavailable.</p>
        <Button variant="dark" className="mt-6" onClick={reset}>
          Try again
        </Button>
      </div>
    </div>
  );
}
