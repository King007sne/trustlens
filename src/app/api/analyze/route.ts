import { NextRequest, NextResponse } from "next/server";
import { analyzeImage, UserError } from "@/lib/analyze";
import { fetchImage, MAX_BYTES } from "@/lib/safeFetch";
import { clientIp } from "@/lib/clientIp";
import { FREE_CHECKS, isValidId, loadImage, loadReport, removeImage, sweepExpiredImages, takeQuota } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;

const quotaError = () =>
  NextResponse.json(
    { error: `You've used your ${FREE_CHECKS} free checks for today. Pro ($7/mo) unlocks unlimited and bulk checks.` },
    { status: 429 },
  );

/**
 * Accepts one of:
 *  - multipart form with `file`             (local / direct mode; takes a check from the quota)
 *  - JSON { url }                           (takes a check from the quota)
 *  - JSON { uploadId }                      (a file already PUT to storage via /api/upload, which took the check)
 */
export async function POST(req: NextRequest) {
  void sweepExpiredImages();
  try {
    const type = req.headers.get("content-type") ?? "";

    if (type.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) throw new UserError("No file received.");
      if (file.size > MAX_BYTES) throw new UserError("Image is larger than 15 MB.");
      const quota = await takeQuota(clientIp(req));
      if (!quota.ok) return quotaError();
      const report = await analyzeImage(Buffer.from(await file.arrayBuffer()), { kind: "upload", name: file.name.slice(0, 120) || "upload" });
      return NextResponse.json({ id: report.id, remaining: quota.remaining });
    }

    const body = await req.json().catch(() => ({}));

    if (body?.uploadId !== undefined) {
      const id = String(body.uploadId);
      if (!isValidId(id)) throw new UserError("Unknown upload.");
      // Re-posting the same upload returns the existing receipt instead of re-running a check.
      if (await loadReport(id)) return NextResponse.json({ id });
      const img = await loadImage(id);
      if (!img) throw new UserError("The upload didn't arrive or has expired. Please try again.");
      if (img.buf.length > MAX_BYTES) {
        await removeImage(id);
        throw new UserError("Image is larger than 15 MB.");
      }
      const name = String(body.name ?? "upload").slice(0, 120);
      const report = await analyzeImage(img.buf, { kind: "upload", name }, { id, alreadyStored: true });
      return NextResponse.json({ id: report.id });
    }

    const url = String(body?.url ?? "").trim();
    if (!/^https?:\/\//i.test(url)) throw new UserError("Paste a direct image link starting with http:// or https://");
    const quota = await takeQuota(clientIp(req));
    if (!quota.ok) return quotaError();
    let got;
    try {
      got = await fetchImage(url);
    } catch (e) {
      throw new UserError(`Couldn't download that image: ${e instanceof Error ? e.message : e}`);
    }
    const name = new URL(got.finalUrl).pathname.split("/").pop() || got.finalUrl;
    const report = await analyzeImage(got.buf, { kind: "url", name, url: got.finalUrl });
    return NextResponse.json({ id: report.id, remaining: quota.remaining });
  } catch (e) {
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Something went wrong analysing that image." }, { status: 500 });
  }
}
