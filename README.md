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

| What | Local (dev) | Production (default) | Also supported |
|---|---|---|---|
| Reports, file-hash history, daily quota | `.data/` + memory | **Neon** Postgres (`db/schema.sql`) | Supabase (`supabase/migrations/001_init.sql`) |
| Uploaded images | `.data/images` | **Vercel Blob**, deleted after 1 day (`ttlDays`) | Cloudflare R2 + lifecycle rule |

Each backend switches on when its environment variables are set (`src/lib/store.ts`): `DATABASE_URL` (or
`POSTGRES_URL`) for Neon, `BLOB_READ_WRITE_TOKEN` for Blob, then the Supabase and R2 variables. On Vercel the app
refuses to start a check without storage, rather than writing to a disk that disappears.

**How an upload works in production.** Vercel caps request and response bodies at 4.5 MB, and phone photos are
often bigger. So the browser asks `/api/upload`, which takes one check from the quota and returns a signed
10-minute upload ticket. With that ticket `/api/upload/blob` issues a Blob client token for exactly one path,
`uploads/<id>`, limited to JPG/PNG/WebP up to 15 MB, and the browser uploads **straight to Blob**. It then calls
`/api/analyze` with the upload id. Receipt images are served by redirecting to the Blob URL. (With R2 instead, the
browser PUTs to a 10-minute presigned R2 URL.)

## Deploy to Vercel

1. **Vercel project.** Import the GitHub repo in Vercel (framework: Next.js).
2. **Database.** `vercel integration add neon`, then run `db/schema.sql` once against `DATABASE_URL`
   (Neon console → SQL Editor works).
3. **Images.** `vercel blob create-store trustlens-images --access public --yes` (connects it to the project).
4. **Settings.** Add `IP_HASH_SALT` (a long random string) and `PUBLIC_BASE_URL` (your Vercel URL, later your
   domain). Push to `main` to deploy.
5. **Domain (optional).** Vercel → Settings → Domains. Then update `PUBLIC_BASE_URL` and `TRUSTLENS_URL` in
   `extension/background.js`.

<details><summary>Using Supabase and Cloudflare R2 instead</summary>

- **Supabase:** run `supabase/migrations/001_init.sql` in the SQL Editor; set `SUPABASE_URL` and
  `SUPABASE_SERVICE_ROLE_KEY` (and leave `DATABASE_URL` unset).
- **R2:** create a bucket with a 1-day lifecycle rule on `uploads/`, paste `r2-cors.json` as its CORS policy, create
  an Object Read & Write token, and set the `R2_*` variables (and leave `BLOB_READ_WRITE_TOKEN` unset).
</details>

## Privacy & limits

- Uploaded images are deleted after `IMAGE_TTL_HOURS` (default 24). Reports keep only the hash and findings.
- `FREE_CHECKS_PER_DAY` (default 3) per IP per UTC day. Only a salted hash of the IP is stored.
- The database is only reachable with the server-side connection string; nothing is exposed to the browser.
  (With Supabase, tables have row-level security on and the functions are revoked from `anon`.)
- URL fetching blocks private and loopback addresses (SSRF guard), follows at most 3 redirects, and stops at 15 MB.

## Browser extension

`extension/` is a Manifest V3 extension that adds **Check with TrustLens** to the right-click menu on images.
Load it from `chrome://extensions` → Developer mode → Load unpacked. Set `TRUSTLENS_URL` in `background.js` to your deployed site.

## Production notes

- `@contentauth/c2pa-node` is a native module. Its install step downloads the Linux binary on Vercel's build
  machine, and `next.config.ts` bundles that binary with `/api/analyze` only. Use Node 22+.
- `/api/analyze` needs up to ~20 s when the detectors are on; `maxDuration` is 60 s.
