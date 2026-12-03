import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { StoreUnavailableError } from "@/lib/server/store";
import { SessionsUnavailableError } from "@/lib/server/session";

export function json<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, {
    ...init,
    headers: { "Cache-Control": "no-store", ...(init?.headers ?? {}) },
  });
}

export function errorResponse(status: number, error: string, extra?: Record<string, unknown>) {
  return json({ error, ...extra }, { status });
}

/** Rejects cross-site mutation requests (CSRF defence in depth on top of SameSite cookies). */
export function assertSameOrigin(request: Request): NextResponse | null {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return errorResponse(403, "Missing origin.");
  try {
    if (new URL(origin).host !== host) return errorResponse(403, "Cross-origin request rejected.");
  } catch {
    return errorResponse(403, "Invalid origin.");
  }
  return null;
}

export function clientKey(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "anonymous"
  );
}

/** Maps known errors to safe responses; never leaks stack traces or raw provider errors. */
export function handleRouteError(error: unknown, context: string) {
  if (error instanceof ZodError) {
    return errorResponse(400, "Invalid request.", {
      issues: error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  if (error instanceof StoreUnavailableError) return errorResponse(503, error.message, { code: "store_unavailable" });
  if (error instanceof SessionsUnavailableError) {
    return errorResponse(503, error.message, { code: "sessions_unavailable" });
  }
  console.error(`[oasis:${context}]`, error);
  return errorResponse(500, "Something went wrong. Please try again.");
}
