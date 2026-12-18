import type { Report } from "../types";

export interface StoredImage {
  buf: Buffer;
  mime: string;
}

export interface ImageStore {
  kind: "local" | "r2" | "blob";
  /** How the browser uploads files: PUT to a presigned URL (R2), Vercel Blob's client upload, or through /api/analyze. */
  directUpload: "presigned-put" | "vercel-blob" | null;
  put(id: string, buf: Buffer, mime: string): Promise<void>;
  get(id: string): Promise<StoredImage | null>;
  remove(id: string): Promise<void>;
  /** Cheap existence + freshness check (no body download). */
  exists(id: string): Promise<boolean>;
  /** A short-lived URL the browser can GET the image from directly, or null to stream it through the app. */
  presignDownload: ((id: string) => Promise<string>) | null;
  /** A short-lived URL the browser can PUT a file to directly, or null if this store has none. */
  presignUpload: ((id: string) => Promise<string>) | null;
  /** Deletes expired images. R2 does this with a bucket lifecycle rule instead. */
  sweep(): Promise<void>;
}

export interface DataStore {
  kind: "local" | "supabase" | "postgres";
  saveReport(r: Report): Promise<void>;
  loadReport(id: string): Promise<Report | null>;
  /** Records one check of a file; returns how often it had been checked before. */
  recordHash(sha256: string): Promise<{ timesSeen: number; firstSeen?: string }>;
  takeQuota(ipHash: string, limit: number): Promise<{ ok: boolean; remaining: number }>;
}
