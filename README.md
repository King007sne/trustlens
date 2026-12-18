# TrustLens: image provenance & authenticity checker

Upload an image, paste a screenshot, or paste an image URL. You get a 3-tier verdict
(**Verified origin**, **Unverified**, **Likely AI / recycled**), a 0–100 trust score, and a shareable
**Trust Receipt** at `/r/<id>`.

## What it checks

| Signal | How | Weight |
|---|---|---|
| C2PA Content Credentials | `@contentauth/c2pa-node`, validated against the official C2PA trust list + the Content Credentials interim list | Strongest. Only trusted signers can produce "Verified" |
| Tampering | C2PA hash/signature mismatch | Hard fail |
| EXIF / XMP / IPTC | `exifr`: camera, lens, exposure, timestamp, GPS, software, IPTC `trainedAlgorithmicMedia` | Supporting |
| AI generator fingerprints | PNG text chunks (Automatic1111, ComfyUI, InvokeAI, NovelAI), Midjourney / DALL·E / SD / Google AI strings | Hard fail |
| AI pixel detector | Sightengine `genai` (optional key) | Probabilistic |
| Reverse image search | SerpApi Google Lens exact matches (optional key) | Recycled-photo detection |
| Local history | SHA-256 of each file: "checked N times before" | Context |

## Run

```powershell
npm install
npm run dev
```

Open http://localhost:3000. With no storage settings it keeps everything on local disk in `.data/`.
Copy `.env.example` to `.env.local` to add keys. Without detector keys, the AI detector and reverse search are
shown as "not enabled" and never faked.

## Storage

| What | Local (dev) | Production |
|---|---|---|
| Reports, file-hash history, daily quota | `.data/` + memory | **Supabase** Postgres (`supabase/migrations/001_init.sql`) |
| Uploaded images | `.data/images` | **Cloudflare R2**, deleted after 24 h by a lifecycle rule |

Each backend switches on when its environment variables are set (`src/lib/store.ts`). On Vercel the app refuses to
start a check without them, rather than writing to a disk that disappears.

**How an upload works in production.** Vercel caps request and response bodies at 4.5 MB, and phone photos are
often bigger. So the browser asks `/api/upload` for a 10-minute signed URL, which also takes one check from the
quota, and PUTs the file **straight to R2**. It then calls `/api/analyze` with the upload id. Receipt images are
served by redirecting to a 1-hour signed R2 link. Image bytes never pass through a function's request or response.

## Deploy to Vercel

1. **Supabase.** Create a project. Open SQL Editor, paste `supabase/migrations/001_init.sql` and run it.
   From Project Settings → API, copy the project URL and the `service_role` key.
2. **Cloudflare R2.** Create a bucket (e.g. `trustlens-uploads`).
   - *Settings → Object lifecycle rules:* add a rule for prefix `uploads/` that deletes objects after **1 day**.
   - *Settings → CORS policy:* paste `r2-cors.json`, with your real domain in `AllowedOrigins`.
   - *R2 → Manage API tokens:* create a token with **Object Read & Write** on this bucket only. Copy the access key
     id, the secret and your account id.
3. **Vercel.** Push this folder to a GitHub repo and import it in Vercel (framework: Next.js, root: this folder).
   Add every variable from `.env.example` under Settings → Environment Variables, and set `PUBLIC_BASE_URL` to the
   Vercel URL (later, your own domain). Deploy.
4. **Domain (optional).** Vercel → Settings → Domains → add yours and follow the DNS instructions. Then update
   `PUBLIC_BASE_URL`, the R2 CORS origins and `TRUSTLENS_URL` in `extension/background.js`.

## Privacy & limits

- Uploaded images are deleted after `IMAGE_TTL_HOURS` (default 24). Reports keep only the hash and findings.
- `FREE_CHECKS_PER_DAY` (default 3) per IP per UTC day. Only a salted hash of the IP is stored.
- Supabase tables have row-level security on and no policies, and the SQL functions are revoked from `anon`.
  Only the server, using the service-role key, can touch the data.
- URL fetching blocks private and loopback addresses (SSRF guard), follows at most 3 redirects, and stops at 15 MB.

## Browser extension

`extension/` is a Manifest V3 extension that adds **Check with TrustLens** to the right-click menu on images.
Load it from `chrome://extensions` → Developer mode → Load unpacked. Set `TRUSTLENS_URL` in `background.js` to your deployed site.

## Production notes

- `@contentauth/c2pa-node` is a native module. Its install step downloads the Linux binary on Vercel's build
  machine, and `next.config.ts` bundles that binary with `/api/analyze` only. Use Node 22+.
- `/api/analyze` needs up to ~20 s when the detectors are on; `maxDuration` is 60 s.
