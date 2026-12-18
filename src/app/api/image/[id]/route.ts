import { imageExists, isValidId, loadImage, presignDownload } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isValidId(id)) return new Response("Not found", { status: 404 });

  // R2: send the browser (or the reverse-search crawler) straight to a short-lived signed URL.
  // Serverless responses are capped at 4.5 MB, and photos are often bigger.
  const direct = await presignDownload(id);
  if (direct) {
    if (!(await imageExists(id))) return new Response("Image expired or not found", { status: 404 });
    return new Response(null, { status: 302, headers: { Location: direct, "Cache-Control": "private, max-age=600" } });
  }

  const img = await loadImage(id);
  if (!img) return new Response("Image expired or not found", { status: 404 });
  return new Response(new Uint8Array(img.buf), {
    headers: {
      "Content-Type": img.mime,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
