import { createHash } from "crypto";
import { newId } from "../ids";
import type { Report } from "../types";
import { readC2pa } from "./c2pa";
import { readMetadata, sniffMime } from "./metadata";
import { detectAi, reverseSearch } from "./external";
import { buildSignals, decide } from "./verdict";
import { IMAGE_TTL_MS, recordHash, removeImage, saveImage, saveReport } from "../store";

export class UserError extends Error {}


export async function analyzeImage(
  buf: Buffer,
  source: Report["source"],
  opts: { id?: string; alreadyStored?: boolean } = {},
): Promise<Report> {
  const mimeType = sniffMime(buf);
  if (!mimeType) {
    if (opts.alreadyStored && opts.id) await removeImage(opts.id).catch(() => undefined);
    throw new UserError("That file isn't a JPG, PNG or WebP image.");
  }

  const id = opts.id ?? newId();
  const sha256 = createHash("sha256").update(buf).digest("hex");
  if (!opts.alreadyStored) await saveImage(id, buf, mimeType);

  const base = process.env.PUBLIC_BASE_URL?.replace(/\/$/, "");
  const publicUrl = source.kind === "url" && source.url ? source.url : base ? `${base}/api/image/${id}` : null;

  const [c2pa, metadata, ai, reverse, history] = await Promise.all([
    readC2pa(buf, mimeType),
    readMetadata(buf, mimeType),
    detectAi(buf, mimeType),
    reverseSearch(publicUrl),
    recordHash(sha256),
  ]);

  const signals = buildSignals({ c2pa, metadata, ai, reverse, history });
  const { verdict, score, headline, summary } = decide(signals, c2pa);
  const now = Date.now();
  const report: Report = {
    id,
    createdAt: new Date(now).toISOString(),
    expiresImageAt: new Date(now + IMAGE_TTL_MS).toISOString(),
    source,
    sha256,
    mimeType,
    verdict,
    score,
    headline,
    summary,
    signals,
    c2pa,
    metadata,
    ai,
    reverse,
    history,
  };
  await saveReport(report);
  return report;
}
