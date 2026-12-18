/** Local-disk backend for development. Not for serverless hosts: their disk is not shared or kept. */
import { promises as fs } from "fs";
import path from "path";
import type { Report } from "../types";
import type { DataStore, ImageStore, StoredImage } from "./types";

const ROOT = process.env.DATA_DIR ?? path.join(process.cwd(), ".data");
const REPORTS = path.join(ROOT, "reports");
const IMAGES = path.join(ROOT, "images");
const HASHES = path.join(ROOT, "hashes.json");

async function ensure() {
  await fs.mkdir(REPORTS, { recursive: true });
  await fs.mkdir(IMAGES, { recursive: true });
}

export function localImages(ttlMs: number): ImageStore {
  let lastSweep = 0;
  return {
    kind: "local",
    directUpload: null,
    async put(id, buf, mime) {
      await ensure();
      await fs.writeFile(path.join(IMAGES, `${id}.bin`), buf);
      await fs.writeFile(path.join(IMAGES, `${id}.json`), JSON.stringify({ mime, createdAt: Date.now() }));
    },
    async get(id): Promise<StoredImage | null> {
      try {
        const meta = JSON.parse(await fs.readFile(path.join(IMAGES, `${id}.json`), "utf8"));
        if (Date.now() - meta.createdAt > ttlMs) return null;
        return { buf: await fs.readFile(path.join(IMAGES, `${id}.bin`)), mime: meta.mime };
      } catch {
        return null;
      }
    },
    async remove(id) {
      await fs.rm(path.join(IMAGES, `${id}.bin`), { force: true });
      await fs.rm(path.join(IMAGES, `${id}.json`), { force: true });
    },
    async exists(id) {
      try {
        const meta = JSON.parse(await fs.readFile(path.join(IMAGES, `${id}.json`), "utf8"));
        return Date.now() - meta.createdAt <= ttlMs;
      } catch {
        return false;
      }
    },
    presignUpload: null,
    presignDownload: null,
    async sweep() {
      if (Date.now() - lastSweep < 600_000) return;
      lastSweep = Date.now();
      try {
        for (const f of await fs.readdir(IMAGES)) {
          if (!f.endsWith(".json")) continue;
          try {
            const meta = JSON.parse(await fs.readFile(path.join(IMAGES, f), "utf8"));
            if (Date.now() - meta.createdAt > ttlMs) await this.remove(f.slice(0, -5));
          } catch { /* skip */ }
        }
      } catch { /* dir missing */ }
    },
  };
}

type HashIndex = Record<string, { count: number; firstSeen: string }>;

export function localData(): DataStore {
  let hashLock: Promise<unknown> = Promise.resolve();
  const usage = new Map<string, { day: string; count: number }>();
  return {
    kind: "local",
    async saveReport(r: Report) {
      await ensure();
      await fs.writeFile(path.join(REPORTS, `${r.id}.json`), JSON.stringify(r, null, 2));
    },
    async loadReport(id) {
      try {
        return JSON.parse(await fs.readFile(path.join(REPORTS, `${id}.json`), "utf8"));
      } catch {
        return null;
      }
    },
    recordHash(sha256) {
      const run = hashLock.then(async () => {
        await ensure();
        let idx: HashIndex = {};
        try { idx = JSON.parse(await fs.readFile(HASHES, "utf8")); } catch { /* new */ }
        const prev = idx[sha256];
        idx[sha256] = { count: (prev?.count ?? 0) + 1, firstSeen: prev?.firstSeen ?? new Date().toISOString() };
        await fs.writeFile(HASHES, JSON.stringify(idx));
        return { timesSeen: prev?.count ?? 0, firstSeen: prev?.firstSeen };
      });
      hashLock = run.catch(() => undefined);
      return run;
    },
    async takeQuota(ipHash, limit) {
      const day = new Date().toISOString().slice(0, 10);
      const cur = usage.get(ipHash);
      const count = cur && cur.day === day ? cur.count : 0;
      if (count >= limit) return { ok: false, remaining: 0 };
      usage.set(ipHash, { day, count: count + 1 });
      return { ok: true, remaining: limit - count - 1 };
    },
  };
}
