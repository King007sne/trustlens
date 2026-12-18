/**
 * Upload tickets: /api/upload takes a check from the quota and hands out `id.expiry.signature`.
 * /api/upload/blob only issues a Blob client token for uploads/<id> when the ticket verifies,
 * so nobody can upload without going through the quota.
 */
import { createHmac, timingSafeEqual } from "crypto";

const TICKET_MS = 10 * 60_000;

function secret() {
  // Any server-only secret works. The Blob token is always present when tickets are used.
  const s = process.env.UPLOAD_TICKET_SECRET ?? process.env.BLOB_READ_WRITE_TOKEN ?? process.env.IP_HASH_SALT;
  if (!s) throw new Error("No secret available to sign upload tickets.");
  return s;
}

const sign = (payload: string) => createHmac("sha256", secret()).update(`upload-ticket:${payload}`).digest("base64url");

export function issueTicket(id: string) {
  const payload = `${id}.${Date.now() + TICKET_MS}`;
  return `${payload}.${sign(payload)}`;
}

/** Returns the upload id if the ticket is genuine and unexpired, else null. */
export function verifyTicket(ticket: string | null | undefined): string | null {
  const parts = String(ticket ?? "").split(".");
  if (parts.length !== 3) return null;
  const [id, exp, sig] = parts;
  if (!(Number(exp) > Date.now())) return null;
  const want = Buffer.from(sign(`${id}.${exp}`));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? id : null;
}
