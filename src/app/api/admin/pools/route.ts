import { adminPoolSchema, requireAdmin, toPoolUpsert, validateAgainstChain } from "@/lib/server/admin";
import { assertSameOrigin, clientKey, errorResponse, handleRouteError, json } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  try {
    const store = getStore();
    const pools = await store.listPools({ includeUnpublished: true });
    return json({ pools, store: { kind: store.kind, writable: store.writable } });
  } catch (error) {
    return handleRouteError(error, "admin:pools:get");
  }
}

export async function POST(request: Request) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  const limited = rateLimit(`admin:${clientKey(request)}`, { limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const input = adminPoolSchema.parse(await request.json());
    const store = getStore();
    const existing = input.id ? await store.getPool(input.id, { includeUnpublished: true }) : null;
    if (input.id && !existing) return errorResponse(404, "Pool not found.");
    if (!existing) {
      const clash = await store.getPool(input.slug, { includeUnpublished: true });
      if (clash) return errorResponse(409, "A pool with this slug already exists.");
    }

    const chainProblem = await validateAgainstChain(input);
    if (chainProblem) return errorResponse(422, chainProblem);

    const saved = await store.upsertPool(toPoolUpsert(input, existing));
    await store.audit({
      actor: admin.address,
      action: existing ? "pool.update" : "pool.create",
      target: saved.id,
      payload: { status: saved.editorialStatus, published: saved.published, contract: saved.contractAddress ?? null },
    });
    return json({ pool: saved });
  } catch (error) {
    return handleRouteError(error, "admin:pools:post");
  }
}
