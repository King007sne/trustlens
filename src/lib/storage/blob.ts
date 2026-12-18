/**
 * Vercel Blob backend for uploaded images. Uses BLOB_READ_WRITE_TOKEN, which Vercel adds to the
 * project when a Blob store is connected. Objects live at uploads/<id> and are written with
 * ttlDays, so Blob deletes them itself after a day; get() also refuses anything past the app TTL.
 *
 * Browser uploads go straight to Blob through /api/upload/blob (Vercel's client-upload flow), so
 * photos never pass through a function body.
 */
import { BlobNotFoundError, del, head, put } from "@vercel/blob";
import type { ImageStore, StoredImage } from "./types";

export const blobPath = (id: string) => `uploads/${id}`;
export const BLOB_TTL_DAYS = 1;

export function blobImages(ttlMs: number): ImageStore {
  const meta = async (id: string) => {
    try {
      return await head(blobPath(id));
    } catch (e) {
      if (e instanceof BlobNotFoundError) return null;
      throw e;
    }
  };
  const fresh = (uploadedAt: Date) => Date.now() - new Date(uploadedAt).getTime() <= ttlMs;

  return {
    kind: "blob",
    async put(id, buf, mime) {
      await put(blobPath(id), buf, {
        access: "public",
        contentType: mime,
        addRandomSuffix: false,
        allowOverwrite: false,
        ttlDays: BLOB_TTL_DAYS,
      });
    },
    async get(id): Promise<StoredImage | null> {
      const m = await meta(id);
      if (!m || !fresh(m.uploadedAt)) return null;
      const res = await fetch(m.url, { cache: "no-store" });
      if (!res.ok) return null;
      return { buf: Buffer.from(await res.arrayBuffer()), mime: m.contentType };
    },
    async remove(id) {
      await del(blobPath(id)).catch(() => undefined);
    },
    async exists(id) {
      const m = await meta(id);
      return Boolean(m && fresh(m.uploadedAt));
    },
    directUpload: "vercel-blob",
    presignUpload: null,
    async presignDownload(id) {
      // Blob objects are public at an unguessable path (uploads/<96-bit id>), the same reach as the
      // receipt link itself. Redirecting keeps large photos out of the function response.
      const m = await meta(id);
      if (!m) throw new Error("not found");
      return m.url;
    },
    async sweep() {
      /* Blob deletes objects itself (ttlDays) */
    },
  };
}
