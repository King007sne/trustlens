/**
 * Cloudflare R2 backend for uploaded images, over R2's S3-compatible API.
 * Give the bucket a lifecycle rule that deletes objects under "uploads/" after 1 day;
 * get() also refuses anything older than the TTL, in case the rule runs late.
 */
import { AwsClient } from "aws4fetch";
import type { ImageStore, StoredImage } from "./types";

export interface R2Config {
  endpoint: string; // https://<account-id>.r2.cloudflarestorage.com
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

const UPLOAD_URL_SECONDS = 600;
const DOWNLOAD_URL_SECONDS = 3600;

export function r2Images(cfg: R2Config, ttlMs: number): ImageStore {
  const aws = new AwsClient({
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    service: "s3",
    region: "auto",
  });
  const objectUrl = (id: string) => `${cfg.endpoint.replace(/\/$/, "")}/${cfg.bucket}/uploads/${id}`;

  return {
    kind: "r2",
    directUpload: "presigned-put",
    async put(id, buf, mime) {
      const res = await aws.fetch(objectUrl(id), {
        method: "PUT",
        body: new Uint8Array(buf),
        headers: { "Content-Type": mime },
      });
      if (!res.ok) throw new Error(`R2 put ${res.status}: ${await res.text()}`);
    },
    async get(id): Promise<StoredImage | null> {
      const res = await aws.fetch(objectUrl(id), { method: "GET" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`R2 get ${res.status}`);
      const modified = Date.parse(res.headers.get("last-modified") ?? "");
      if (Number.isFinite(modified) && Date.now() - modified > ttlMs) return null;
      return {
        buf: Buffer.from(await res.arrayBuffer()),
        mime: res.headers.get("content-type") ?? "application/octet-stream",
      };
    },
    async remove(id) {
      await aws.fetch(objectUrl(id), { method: "DELETE" });
    },
    async exists(id) {
      const res = await aws.fetch(objectUrl(id), { method: "HEAD" });
      if (!res.ok) return false;
      const modified = Date.parse(res.headers.get("last-modified") ?? "");
      return !(Number.isFinite(modified) && Date.now() - modified > ttlMs);
    },
    async presignUpload(id) {
      const url = new URL(objectUrl(id));
      url.searchParams.set("X-Amz-Expires", String(UPLOAD_URL_SECONDS));
      const signed = await aws.sign(url.toString(), { method: "PUT", aws: { signQuery: true } });
      return signed.url;
    },
    async presignDownload(id) {
      const url = new URL(objectUrl(id));
      url.searchParams.set("X-Amz-Expires", String(DOWNLOAD_URL_SECONDS));
      const signed = await aws.sign(url.toString(), { method: "GET", aws: { signQuery: true } });
      return signed.url;
    },
    async sweep() {
      /* handled by the bucket's lifecycle rule */
    },
  };
}
