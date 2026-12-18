/**
 * Vercel Blob client-upload endpoint. The browser's `upload()` call asks here for a short-lived
 * token scoped to exactly one path, uploads/<id>. A token is only issued for a valid ticket from
 * /api/upload (which took a check from the quota), and Blob itself enforces the type, size and
 * one-day expiry.
 */
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { ACCEPTED_TYPES } from "@/lib/clientIp";
import { MAX_BYTES } from "@/lib/safeFetch";
import { verifyTicket } from "@/lib/ticket";
import { BLOB_TTL_DAYS, blobPath } from "@/lib/storage/blob";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const id = verifyTicket(clientPayload);
        if (!id || pathname !== blobPath(id)) throw new Error("Upload not authorised.");
        return {
          allowedContentTypes: ACCEPTED_TYPES,
          maximumSizeInBytes: MAX_BYTES,
          addRandomSuffix: false,
          allowOverwrite: false,
          ttlDays: BLOB_TTL_DAYS,
        };
      },
      onUploadCompleted: async () => {
        /* analysis is started by the browser via /api/analyze */
      },
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Upload failed" }, { status: 400 });
  }
}
