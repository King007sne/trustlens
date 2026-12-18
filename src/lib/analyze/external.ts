import type { ReverseMatch } from "../types";

const TIMEOUT_MS = 20000;

/** Sightengine "genai" model: probability (0-1) that an image is AI-generated. */
export async function detectAi(
  buf: Buffer,
  mime: string,
): Promise<{ configured: boolean; score?: number; provider?: string; error?: string }> {
  const user = process.env.SIGHTENGINE_API_USER;
  const secret = process.env.SIGHTENGINE_API_SECRET;
  if (!user || !secret) return { configured: false };
  try {
    const form = new FormData();
    form.append("media", new Blob([new Uint8Array(buf)], { type: mime }), "image");
    form.append("models", "genai");
    form.append("api_user", user);
    form.append("api_secret", secret);
    const res = await fetch("https://api.sightengine.com/1.0/check.json", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const json = await res.json();
    if (json.status !== "success") return { configured: true, provider: "Sightengine", error: json.error?.message ?? "Request failed" };
    return { configured: true, provider: "Sightengine", score: json.type?.ai_generated };
  } catch (e) {
    return { configured: true, provider: "Sightengine", error: e instanceof Error ? e.message : String(e) };
  }
}

/** SerpApi Google Lens: where else does this exact image appear online? Needs a publicly reachable image URL. */
export async function reverseSearch(
  publicImageUrl: string | null,
): Promise<{ configured: boolean; matches: ReverseMatch[]; error?: string; skippedReason?: string }> {
  const key = process.env.SERPAPI_API_KEY;
  if (!key) return { configured: false, matches: [] };
  if (!publicImageUrl)
    return {
      configured: true,
      matches: [],
      skippedReason: "Uploaded files need a public URL for reverse search. Set PUBLIC_BASE_URL when deployed.",
    };
  try {
    const params = new URLSearchParams({ engine: "google_lens", type: "exact_matches", url: publicImageUrl, api_key: key });
    const res = await fetch(`https://serpapi.com/search.json?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS * 2) });
    const json = await res.json();
    if (json.error && !/hasn't returned any results/i.test(json.error)) return { configured: true, matches: [], error: json.error };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const list: any[] = json.exact_matches ?? json.visual_matches ?? [];
    let ownHost = "";
    try { ownHost = new URL(publicImageUrl).hostname; } catch { /* ignore */ }
    const matches = list
      .filter((m) => m?.link && !(ownHost && m.link.includes(ownHost)))
      .slice(0, 12)
      .map((m) => ({ title: String(m.title ?? m.link), link: String(m.link), source: m.source, thumbnail: m.thumbnail }));
    return { configured: true, matches };
  } catch (e) {
    return { configured: true, matches: [], error: e instanceof Error ? e.message : String(e) };
  }
}
