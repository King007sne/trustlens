/**
 * Step 1 of a file check: validate the file, take a free check from the quota, and tell the
 * browser how to upload it.
 *   - { mode: "blob", id, pathname, ticket }  → Vercel Blob client upload via /api/upload/blob
 *   - { mode: "presigned", id, url }          → PUT straight to R2
 *   - { mode: "direct" }                      → post the file to /api/analyze (local dev)
 * Direct-to-storage uploads keep large photos out of the function, whose request body is
 * capped at 4.5 MB on Vercel.
 */
import { NextRequest, NextResponse } from "next/server";
import { newId } from "@/lib/ids";
import { MAX_BYTES } from "@/lib/safeFetch";
import { ACCEPTED_TYPES, clientIp } from "@/lib/clientIp";
import { issueTicket } from "@/lib/ticket";
import { blobPath } from "@/lib/storage/blob";
import { FREE_CHECKS, directUploadMode, presignUpload, takeQuota } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const type = String(body?.type ?? "");
  const size = Number(body?.size ?? 0);
  if (!ACCEPTED_TYPES.includes(type)) return NextResponse.json({ error: "Please use a JPG, PNG or WebP image." }, { status: 400 });
  if (!(size > 0) || size > MAX_BYTES) return NextResponse.json({ error: "Image is larger than 15 MB." }, { status: 400 });

  const mode = directUploadMode();
  if (!mode) return NextResponse.json({ mode: "direct" });

  const quota = await takeQuota(clientIp(req));
  if (!quota.ok) {
    return NextResponse.json(
      { error: `You've used your ${FREE_CHECKS} free checks for today. Pro ($7/mo) unlocks unlimited and bulk checks.` },
      { status: 429 },
    );
  }

  const id = newId();
  if (mode === "vercel-blob") {
    return NextResponse.json({ mode: "blob", id, pathname: blobPath(id), ticket: issueTicket(id), remaining: quota.remaining });
  }
  const url = await presignUpload(id);
  return NextResponse.json({ mode: "presigned", id, url, remaining: quota.remaining });
}
