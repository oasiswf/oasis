import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { adminMediaSchema, requireAdmin } from "@/lib/server/admin";
import { serverEnv } from "@/lib/server/env";
import { assertSameOrigin, clientKey, errorResponse, handleRouteError, json } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024;

/** Detects the image type from magic bytes — the client-supplied MIME type is not trusted. */
function sniffImage(bytes: Uint8Array): { ext: string; mime: string } | null {
  const b = bytes;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", mime: "image/png" };
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  if (ascii(4, 12) === "ftypavif") return { ext: "avif", mime: "image/avif" };
  return null;
}

async function storeFile(bytes: Uint8Array, kind: { ext: string; mime: string }, assetId: string) {
  const name = `${assetId}/${randomUUID()}.${kind.ext}`;
  if (serverEnv.supabaseUrl && serverEnv.supabaseServiceRoleKey) {
    const supabase = createClient(serverEnv.supabaseUrl, serverEnv.supabaseServiceRoleKey, {
      auth: { persistSession: false },
    });
    const { error } = await supabase.storage
      .from(serverEnv.mediaBucket)
      .upload(name, bytes, { contentType: kind.mime, upsert: false });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    return supabase.storage.from(serverEnv.mediaBucket).getPublicUrl(name).data.publicUrl;
  }
  if (serverEnv.isProduction) throw new Error("File uploads require Supabase Storage in production.");
  // Development only: write into /public/uploads.
  const dir = join(process.cwd(), "public", "uploads", assetId);
  await mkdir(dir, { recursive: true });
  const file = name.split("/")[1];
  await writeFile(join(dir, file), bytes);
  return `/uploads/${assetId}/${file}`;
}

export async function POST(request: Request) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  const limited = rateLimit(`admin-media:${clientKey(request)}`, { limit: 20, windowMs: 60_000 });
  if (limited) return limited;

  try {
    const store = getStore();
    let input: z.infer<typeof adminMediaSchema>;

    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return errorResponse(400, "Attach an image file.");
      if (file.size > MAX_BYTES) return errorResponse(413, "Images must be 10MB or smaller.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const kind = sniffImage(bytes);
      if (!kind) return errorResponse(415, "Only JPEG, PNG, WebP or AVIF images are accepted.");
      const assetId = z.string().regex(/^asset_[a-z0-9_]{1,80}$/).parse(form.get("assetId"));
      const url = await storeFile(bytes, kind, assetId);
      input = adminMediaSchema.parse({
        assetId,
        url,
        kind: form.get("kind") ?? "photo",
        alt: form.get("alt") ?? "",
        sortOrder: form.get("sortOrder") ?? 0,
      });
    } else {
      input = adminMediaSchema.parse(await request.json());
    }

    const media = await store.addMedia(input.assetId, {
      url: input.url,
      kind: input.kind,
      alt: input.alt,
      sortOrder: input.sortOrder,
    });
    await store.audit({ actor: admin.address, action: "media.add", target: input.assetId, payload: { url: input.url } });
    return json({ media });
  } catch (error) {
    return handleRouteError(error, "admin:media:post");
  }
}

export async function DELETE(request: Request) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const admin = await requireAdmin();
  if (admin instanceof Response) return admin;
  try {
    const { id } = z.object({ id: z.string().regex(/^media_[a-z0-9_]{1,64}$/) }).parse(await request.json());
    const store = getStore();
    await store.removeMedia(id);
    await store.audit({ actor: admin.address, action: "media.remove", target: id });
    return json({ ok: true });
  } catch (error) {
    return handleRouteError(error, "admin:media:delete");
  }
}
