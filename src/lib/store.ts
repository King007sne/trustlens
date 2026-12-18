/**
 * Storage facade. Backends are chosen from environment variables:
 *   Data (reports, hash index, quota), first match wins:
 *     - Postgres (Neon) when DATABASE_URL or POSTGRES_URL is set
 *     - Supabase when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set
 *   Images, first match wins:
 *     - Vercel Blob when BLOB_READ_WRITE_TOKEN is set
 *     - Cloudflare R2 when the R2_* variables are set
 *   Otherwise local disk under .data/ (development only).
 */
import { createHash } from "crypto";
import type { Report } from "./types";
import type { DataStore, ImageStore } from "./storage/types";
import { localData, localImages } from "./storage/local";
import { supabaseData } from "./storage/supabase";
import { postgresData } from "./storage/postgres";
import { r2Images } from "./storage/r2";
import { blobImages } from "./storage/blob";

export const IMAGE_TTL_MS = Number(process.env.IMAGE_TTL_HOURS ?? 24) * 3600_000;
export const FREE_CHECKS = Number(process.env.FREE_CHECKS_PER_DAY ?? 3);

const ID_RE = /^[A-Za-z0-9_-]{6,32}$/;
export const isValidId = (id: string) => ID_RE.test(id);

let data: DataStore | null = null;
let images: ImageStore | null = null;

function onServerless() {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

function dataStore(): DataStore {
  if (data) return data;
  const pg = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (pg) data = postgresData(pg);
  else if (url && key) data = supabaseData(url, key);
  else if (onServerless()) throw new Error("Set DATABASE_URL (Neon/Postgres) or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY: local disk storage does not work on serverless hosts.");
  else data = localData();
  return data;
}

function imageStore(): ImageStore {
  if (images) return images;
  const { R2_ACCOUNT_ID, R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  const endpoint = R2_ENDPOINT ?? (R2_ACCOUNT_ID ? `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : undefined);
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    images = blobImages(IMAGE_TTL_MS);
  } else if (endpoint && R2_BUCKET && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY) {
    images = r2Images({ endpoint, bucket: R2_BUCKET, accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY }, IMAGE_TTL_MS);
  } else if (onServerless()) {
    throw new Error("Connect a Vercel Blob store (BLOB_READ_WRITE_TOKEN) or set the R2_* variables: local disk storage does not work on serverless hosts.");
  } else {
    images = localImages(IMAGE_TTL_MS);
  }
  return images;
}

// ---- Images
export const saveImage = (id: string, buf: Buffer, mime: string) => imageStore().put(id, buf, mime);
export const loadImage = (id: string) => (isValidId(id) ? imageStore().get(id) : Promise.resolve(null));
export const removeImage = (id: string) => imageStore().remove(id);
/** "presigned-put" (R2), "vercel-blob", or null (post the file to /api/analyze). */
export const directUploadMode = () => imageStore().directUpload;
export const imageExists = (id: string) => (isValidId(id) ? imageStore().exists(id) : Promise.resolve(false));
/** Returns a short-lived direct download URL, or null when the app should stream the bytes itself. */
export const presignDownload = (id: string) => {
  const s = imageStore();
  return s.presignDownload ? s.presignDownload(id) : Promise.resolve(null);
};
export const sweepExpiredImages = () => imageStore().sweep().catch(() => undefined);
/** Returns a direct-to-storage upload URL, or null when uploads should go through /api/analyze. */
export const presignUpload = (id: string) => {
  const s = imageStore();
  return s.presignUpload ? s.presignUpload(id) : Promise.resolve(null);
};

// ---- Reports & history
export const saveReport = (r: Report) => dataStore().saveReport(r);
export const loadReport = (id: string) => (isValidId(id) ? dataStore().loadReport(id) : Promise.resolve(null));
export const recordHash = (sha256: string) => dataStore().recordHash(sha256);

// ---- Free-tier quota, keyed by a salted hash of the IP so raw IPs are never stored
export function takeQuota(ip: string) {
  const salt = process.env.IP_HASH_SALT ?? "trustlens";
  const ipHash = createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
  return dataStore().takeQuota(ipHash, FREE_CHECKS);
}
