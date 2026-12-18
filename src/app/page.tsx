import { Suspense } from "react";
import { Inspector } from "@/components/Inspector";
import { Accordion } from "@/components/Accordion";
import { Star } from "@/components/BackToTop";
import { FREE_CHECKS } from "@/lib/store";

const d = (ms: number) => ({ ["--d" as string]: `${ms}ms` });

const TIERS = [
  { tone: "bg-sage", title: "Verified origin", body: "Content Credentials from a trusted camera maker or app vendor trace the file to its source. Cryptographic proof." },
  { tone: "bg-ochre", title: "Unverified", body: "No proof either way. Usually a re-upload with its metadata stripped. Ask for the original file." },
  { tone: "bg-oxblood", title: "Likely AI or recycled", body: "AI-generator signatures, synthetic pixels, broken credentials, or a photo that already lives elsewhere online." },
];

const METHOD = [
  ["Content Credentials", "We read and validate C2PA manifests: who signed the file, with what camera or app, and every recorded edit since."],
  ["Metadata forensics", "Camera, lens, exposure, time and place from EXIF and XMP, plus hidden Midjourney, Stable Diffusion, ComfyUI and IPTC AI tags."],
  ["Pixel analysis", "When the metadata is gone, a synthetic-image detector reads the pixels themselves."],
  ["Reverse search", "Exact copies across the web reveal stolen rental, product and dating-profile photographs."],
];

const QUESTIONS = [
  { q: "Why not just show an “AI percentage”?", a: "Detectors guess, and guesses are wrong often enough to cost people money. We weigh cryptographic proof first, metadata second and detectors last, and every receipt shows which kind of evidence each finding is." },
  { q: "What are Content Credentials?", a: "An open standard (C2PA) that cameras from Leica, Sony and Nikon, Google Pixel phones and tools like Adobe Firefly and ChatGPT use to sign images. If the file changes after signing, the signature breaks, and we tell you." },
  { q: "My photo came back “Unverified”. Is it fake?", a: "Not necessarily. Most images online carry no credentials, and social networks strip metadata. Unverified means there is no proof either way, so ask the sender for the original file or a fresh photo with today’s date in it." },
  { q: "What happens to my upload?", a: "It is deleted after 24 hours. The shareable receipt keeps only the file’s SHA-256 fingerprint and the findings, never your image." },
];

const WORDS = ["Camera proof", "Content Credentials", "AI fingerprints", "Recycled listings", "Catfish photos", "Rental scams", "Fake products"];

export default function Home() {
  return (
    <>
      {/* ---------- Hero ---------- */}
      <section className="relative pt-36 pb-24 overflow-hidden">
        <div className="mx-auto max-w-6xl px-6 grid lg:grid-cols-[1.05fr_1fr] gap-14 items-end">
          <div>
            <p className="eyebrow" data-reveal="fade">Before you pay, rent or swipe</p>
            <h1 className="display mt-6 text-[clamp(3.2rem,8.5vw,7.4rem)]">
              <span className="mask-line"><span>Is this</span></span>
              <span className="mask-line"><span style={d(120)}>image</span></span>
              <span className="mask-line"><span style={d(240)}><em className="normal-case italic tracking-normal">real?</em></span></span>
            </h1>
            <p className="mt-8 text-xl text-taupe max-w-md leading-relaxed" data-reveal style={d(380)}>
              Check a listing photo, profile picture or screenshot for camera proof, AI fingerprints and recycled scam images, in seconds.
            </p>
            <p className="mt-6 eyebrow" data-reveal style={d(480)}>{FREE_CHECKS} free checks a day · no sign-up</p>
          </div>
          <div data-reveal style={d(300)}>
            <Suspense>
              <Inspector />
            </Suspense>
          </div>
        </div>
        <Star size={180} className="spin-slow absolute -right-16 top-24 text-line hidden lg:block" />
      </section>

      {/* ---------- Marquee ---------- */}
      <section className="border-y border-line py-6 marquee" aria-hidden>
        <div className="marquee__track">
          {[...WORDS, ...WORDS].map((w, i) => (
            <span key={i} className="display text-3xl sm:text-4xl px-8 flex items-center gap-8">
              {i % 2 ? <em className="normal-case italic tracking-normal">{w}</em> : w}
              <Star size={18} className="text-taupe" />
            </span>
          ))}
        </div>
      </section>

      {/* ---------- Verdicts ---------- */}
      <section id="how" className="mx-auto max-w-6xl px-6 py-28">
        <div className="grid lg:grid-cols-[1fr_1.4fr] gap-14">
          <div>
            <p className="eyebrow" data-reveal="fade">The verdict</p>
            <h2 className="display mt-5 text-5xl sm:text-6xl">
              <span className="mask-line"><span>One clear</span></span>
              <span className="mask-line"><span style={d(120)}>answer</span></span>
            </h2>
            <p className="mt-6 text-taupe max-w-sm leading-relaxed" data-reveal style={d(200)}>
              Every check ends in one of three plain-language verdicts, with the evidence laid out beneath it.
            </p>
          </div>
          <div className="divide-y divide-line border-y border-line">
            {TIERS.map((t, i) => (
              <div key={t.title} className="group py-8 grid grid-cols-[auto_1fr] gap-6 items-baseline" data-reveal style={d(i * 120)}>
                <span className={`h-3 w-3 rounded-full ${t.tone} transition-transform duration-700 group-hover:scale-[2.2]`} />
                <div>
                  <h3 className="text-3xl transition-transform duration-700 group-hover:translate-x-2">{t.title}</h3>
                  <p className="mt-2 text-taupe leading-relaxed max-w-lg">{t.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Method ---------- */}
      <section className="bg-cream">
        <div className="mx-auto max-w-6xl px-6 py-28">
          <p className="eyebrow" data-reveal="fade">The method</p>
          <h2 className="display mt-5 text-5xl sm:text-6xl max-w-3xl">
            <span className="mask-line"><span>Four kinds of</span></span>
            <span className="mask-line"><span style={d(120)}><em className="normal-case italic tracking-normal">evidence</em></span></span>
          </h2>
          <div className="mt-16 grid sm:grid-cols-2 gap-x-16">
            {METHOD.map(([h, b], i) => (
              <div key={h} className="group border-t border-ink/20 py-8 flex gap-6" data-reveal style={d((i % 2) * 140)}>
                <span className="italic text-taupe text-xl w-8">0{i + 1}</span>
                <div>
                  <h3 className="text-2xl uppercase tracking-[0.08em]">{h}</h3>
                  <p className="mt-3 text-taupe leading-relaxed">{b}</p>
                  <span className="mt-4 block h-px w-0 bg-ink transition-all duration-700 group-hover:w-16" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Questions ---------- */}
      <section id="questions" className="mx-auto max-w-6xl px-6 py-28 grid lg:grid-cols-[1fr_1.6fr] gap-14">
        <div>
          <p className="eyebrow" data-reveal="fade">Questions</p>
          <h2 className="display mt-5 text-5xl sm:text-6xl">
            <span className="mask-line"><span>Worth</span></span>
            <span className="mask-line"><span style={d(120)}>asking</span></span>
          </h2>
        </div>
        <Accordion items={QUESTIONS} />
      </section>

      {/* ---------- Pricing ---------- */}
      <section id="pricing" className="border-t border-line">
        <div className="mx-auto max-w-6xl px-6 py-28">
          <p className="eyebrow text-center" data-reveal="fade">Pricing</p>
          <h2 className="display mt-5 text-5xl sm:text-6xl text-center">
            <span className="mask-line"><span>Simple &amp; <em className="normal-case italic tracking-normal">fair</em></span></span>
          </h2>
          <div className="mt-16 grid sm:grid-cols-2 gap-px bg-line border border-line max-w-4xl mx-auto">
            {[
              { name: "Free", price: "$0", per: "", items: [`${FREE_CHECKS} checks per day`, "Shareable Trust Receipts", "Browser extension"], cta: null },
              { name: "Pro", price: "$7", per: "/ month", items: ["Unlimited & bulk checks", "Creator verified-badge links", "Saved report history"], cta: "Coming soon" },
            ].map((p, i) => (
              <div key={p.name} className="bg-ivory p-10 sm:p-12 group" data-reveal style={d(i * 140)}>
                <p className="eyebrow">{p.name}</p>
                <p className="mt-4 text-6xl">{p.price}<span className="text-lg text-taupe italic"> {p.per}</span></p>
                <ul className="mt-8 space-y-3">
                  {p.items.map((it) => (
                    <li key={it} className="flex items-center gap-3"><span className="h-px w-5 bg-ink transition-all duration-500 group-hover:w-8" />{it}</li>
                  ))}
                </ul>
                {p.cta && <button disabled className="btn-line mt-10 w-full">{p.cta}</button>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Extension ---------- */}
      <section className="bg-cream">
        <div className="mx-auto max-w-6xl px-6 py-24 grid sm:grid-cols-2 gap-12 items-center">
          <div>
            <p className="eyebrow" data-reveal="fade">Browser extension</p>
            <h2 className="display mt-5 text-4xl sm:text-5xl">
              <span className="mask-line"><span>Check images</span></span>
              <span className="mask-line"><span style={d(120)}><em className="normal-case italic tracking-normal">where you find them</em></span></span>
            </h2>
          </div>
          <p className="text-xl text-taupe leading-relaxed" data-reveal style={d(200)}>
            Right-click any picture on a marketplace, rental site, job board or dating app and choose
            <em className="text-ink"> Check with TrustLens</em>. The receipt opens in a new tab.
          </p>
        </div>
      </section>
    </>
  );
}
