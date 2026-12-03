import { z } from "zod";
import { adminDocumentSchema, requireAdmin } from "@/lib/server/admin";
import { assertSameOrigin, clientKey, handleRouteError, json } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  const limited = rateLimit(`admin:${clientKey(request)}`, { limit: 60, windowMs: 60_000 });
  if (limited) return limited;
  try {
    const input = adminDocumentSchema.parse(await request.json());
    const store = getStore();
    const doc = await store.addDocument({
      poolId: input.poolId,
      documentType: input.documentType,
      title: input.title,
      url: input.url,
      documentHash: input.documentHash,
      visibility: input.visibility,
    });
    await store.audit({ actor: admin.address, action: "document.publish", target: input.poolId, payload: { id: doc.id } });
    return json({ document: doc });
  } catch (error) {
    return handleRouteError(error, "admin:documents:post");
  }
}

export async function DELETE(request: Request) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  try {
    const { id } = z.object({ id: z.string().regex(/^doc_[a-z0-9]{1,64}$/) }).parse(await request.json());
    const store = getStore();
    await store.removeDocument(id);
    await store.audit({ actor: admin.address, action: "document.remove", target: id });
    return json({ ok: true });
  } catch (error) {
    return handleRouteError(error, "admin:documents:delete");
  }
}
