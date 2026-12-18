/**
 * Step 1 of a file check when images live in R2: take a free check from the quota and hand
 * back a short-lived URL the browser PUTs the file to directly. This keeps large photos out of
 * the serverless function, whose request body is capped at 4.5 MB on Vercel.
 * When no direct-upload store is configured, answers { mode: "direct" } and the browser posts
 * the file to /api/analyze as multipart instead.
 */
import { NextRequest, NextResponse } from "next/server";
import { newId } from "@/lib/ids";
import { MAX_BYTES } from "@/lib/safeFetch";
import { ACCEPTED_TYPES, clientIp } from "@/lib/clientIp";
import { FREE_CHECKS, presignUpload, takeQuota } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const type = String(body?.type ?? "");
  const size = Number(body?.size ?? 0);
  if (!ACCEPTED_TYPES.includes(type)) return NextResponse.json({ error: "Please use a JPG, PNG or WebP image." }, { status: 400 });
  if (!(size > 0) || size > MAX_BYTES) return NextResponse.json({ error: "Image is larger than 15 MB." }, { status: 400 });

  const id = newId();
  const url = await presignUpload(id);
  if (!url) return NextResponse.json({ mode: "direct" });

  const quota = await takeQuota(clientIp(req));
  if (!quota.ok) {
    return NextResponse.json(
      { error: `You've used your ${FREE_CHECKS} free checks for today. Pro ($7/mo) unlocks unlimited and bulk checks.` },
      { status: 429 },
    );
  }
  return NextResponse.json({ mode: "presigned", id, url, remaining: quota.remaining });
}
