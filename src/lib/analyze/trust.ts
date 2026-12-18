/**
 * Trust lists for C2PA signers. A valid signature only proves the file is unchanged since signing;
 * the trust list says whether the signer is a recognised camera maker / app vendor.
 */
const ANCHOR_URLS = (process.env.C2PA_TRUST_ANCHORS ??
  "https://raw.githubusercontent.com/c2pa-org/conformance-public/main/trust-list/C2PA-TRUST-LIST.pem,https://contentcredentials.org/trust/anchors.pem")
  .split(",").map((s) => s.trim()).filter(Boolean);
const ALLOWED_URL = process.env.C2PA_ALLOWED_LIST ?? "https://contentcredentials.org/trust/allowed.pem";

const REFRESH_MS = 24 * 3600_000;
type Lists = { at: number; anchors: string; allowed: string };
let cache: Lists | null = null;
let inflight: Promise<Lists | null> | null = null;

async function getText(url: string): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

export async function getTrustLists(): Promise<{ anchors: string; allowed: string } | null> {
  if (cache && Date.now() - cache.at < REFRESH_MS) return cache;
  inflight ??= (async () => {
    try {
      const anchors = (await Promise.all(ANCHOR_URLS.map(getText))).join("\n");
      const allowed = ALLOWED_URL ? await getText(ALLOWED_URL).catch(() => "") : "";
      if (!anchors.includes("BEGIN CERTIFICATE")) throw new Error("No certificates in trust list");
      cache = { at: Date.now(), anchors, allowed };
    } catch (e) {
      console.warn("C2PA trust list unavailable:", e instanceof Error ? e.message : e);
    } finally {
      inflight = null;
    }
    return cache;
  })();
  return inflight;
}
