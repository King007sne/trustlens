import type { NextRequest } from "next/server";

export function clientIp(req: NextRequest) {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}

export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
