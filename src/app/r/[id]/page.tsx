import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { imageExists, loadReport } from "@/lib/store";
import type { Signal, SignalGroup, Verdict } from "@/lib/types";
import { ShareBox } from "@/components/ShareBox";
import { CountUp, ScoreBar } from "@/components/CountUp";

export const dynamic = "force-dynamic";

const d = (ms: number) => ({ ["--d" as string]: `${ms}ms` });

const V: Record<Verdict, { text: string; eb: string; bg: string; label: string }> = {
  verified: { text: "text-sage", eb: "!text-sage", bg: "bg-sage", label: "Verified" },
  unverified: { text: "text-ochre", eb: "!text-ochre", bg: "bg-ochre", label: "Unverified" },
  likely_ai: { text: "text-oxblood", eb: "!text-oxblood", bg: "bg-oxblood", label: "High risk" },
};

const GROUPS: [SignalGroup, string, string][] = [
  ["provenance", "Content Credentials", "Cryptographic proof"],
  ["metadata", "Metadata forensics", "Supporting evidence"],
  ["reverse", "Reverse image search", "Supporting evidence"],
  ["ai", "AI pixel analysis", "Probabilistic"],
  ["history", "TrustLens history", "Context"],
];

const MARK: Record<Signal["status"], { c: string; word: string }> = {
  pass: { c: "!text-sage", word: "Pass" },
  warn: { c: "!text-ochre", word: "Caution" },
  fail: { c: "!text-oxblood", word: "Red flag" },
  info: { c: "!text-taupe", word: "Note" },
};

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const r = await loadReport((await params).id);
  if (!r) return { title: "Report not found" };
  return { title: `${r.headline} · Trust score ${r.score} · TrustLens`, description: r.summary };
}

/** Reverse-image-search pages that accept an image address. */
function reverseSearchLinks(imageUrl: string): [string, string][] {
  const u = encodeURIComponent(imageUrl);
  return [
    ["Google Lens", `https://lens.google.com/uploadbyurl?url=${u}`],
    ["TinEye", `https://tineye.com/search?url=${u}`],
    ["Bing", `https://www.bing.com/images/search?view=detailv2&iss=sbi&form=SBIVSP&q=imgurl:${u}`],
    ["Yandex", `https://yandex.com/images/search?rpt=imageview&url=${u}`],
  ];
}

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await loadReport(id);
  if (!r) notFound();
  const imageAlive = await imageExists(id);
  const v = V[r.verdict];
  const h = await headers();
  const origin = process.env.PUBLIC_BASE_URL?.replace(/\/$/, "") ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const link = `${origin}/r/${r.id}`;
  // Publicly fetchable copy of the image for search engines: the original URL, or ours while it is kept (24 h).
  const publicImage = r.source.kind === "url" && r.source.url ? r.source.url : imageAlive ? `${origin}/api/image/${r.id}` : null;
  const searchLinks = publicImage ? reverseSearchLinks(publicImage) : [];
  const m = r.metadata;
  const c = r.c2pa;

  const facts: [string, string | undefined][] = [
    ["Format", `${m.format}${m.width ? ` · ${m.width}×${m.height}` : ""} · ${(m.bytes / 1024).toFixed(0)} KB`],
    ["Camera", [m.make, m.model].filter(Boolean).join(" ") || undefined],
    ["Lens", m.lens],
    ["Exposure", m.exposure],
    ["Taken", m.takenAt?.replace("T", " ").slice(0, 19)],
    ["Software", m.software],
    ["C2PA signer", c.present ? [c.generator, c.issuer].filter(Boolean).join(" · ") || "Present" : undefined],
    ["C2PA source", c.digitalSourceTypes.join(", ") || undefined],
    ["C2PA edits", c.actions.join(", ") || undefined],
  ];
  const words = r.headline.split(":")[0].split(" ");

  return (
    <div className="mx-auto max-w-6xl px-6 pt-32 pb-24">
      <div className="flex items-center justify-between gap-4" data-reveal="fade">
        <p className="eyebrow">Trust receipt · <span className="font-mono normal-case tracking-normal">{r.id}</span></p>
        <Link href="/" className="eyebrow !text-ink link-draw">Check another image →</Link>
      </div>

      {/* ---------- Verdict ---------- */}
      <section className="mt-10 grid md:grid-cols-[minmax(0,320px)_1fr] gap-10 lg:gap-16 items-end">
        <div data-reveal="wipe" className="aspect-[4/5] bg-cream overflow-hidden grid place-items-center">
          {imageAlive ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/image/${r.id}`} alt="Checked image" className="h-full w-full object-cover" />
          ) : (
            <p className="text-taupe italic p-8 text-center">The image was deleted after 24 hours for privacy. Its fingerprint is kept below.</p>
          )}
        </div>
        <div className="min-w-0">
          <p className={`eyebrow ${v.eb} flex items-center gap-3`} data-reveal="fade">
            <span className={`h-2 w-2 rounded-full ${v.bg}`} /> {v.label}
            <span className="!text-taupe">· {new Date(r.createdAt).toUTCString().replace(" GMT", "")}</span>
          </p>
          <h1 className={`display mt-5 text-[clamp(2.6rem,6vw,5.2rem)] ${v.text}`}>
            {words.map((w, i) => (
              <span key={i} className="mask-line inline-block mr-[0.25em]"><span style={d(i * 110)}>{w}</span></span>
            ))}
          </h1>
          <div className="mt-8 flex items-baseline gap-3" data-reveal style={d(300)}>
            <span className="text-7xl sm:text-8xl leading-none"><CountUp to={r.score} /></span>
            <span className="italic text-taupe text-xl">/ 100 trust</span>
          </div>
          <ScoreBar score={r.score} tone={v.bg} />
          <p className="mt-8 text-xl leading-relaxed max-w-2xl" data-reveal style={d(450)}>{r.summary}</p>
          <p className="mt-4 text-sm text-taupe break-all" data-reveal style={d(520)}>
            Source:{" "}
            {r.source.kind === "url" ? (
              <a className="link-draw italic" href={r.source.url} rel="nofollow noopener noreferrer" target="_blank">{r.source.url}</a>
            ) : (
              <em>{r.source.name}</em>
            )}
          </p>
        </div>
      </section>

      {/* ---------- Evidence ---------- */}
      <div className="mt-24 grid lg:grid-cols-[1fr_320px] gap-16">
        <div className="space-y-16">
          {GROUPS.map(([g, title, kind]) => {
            const list = r.signals.filter((s) => s.group === g);
            if (!list.length) return null;
            return (
              <section key={g}>
                <div className="flex items-baseline justify-between border-b border-ink pb-3" data-reveal="fade">
                  <h2 className="text-2xl uppercase tracking-[0.1em]">{title}</h2>
                  <span className="eyebrow italic normal-case tracking-normal">{kind}</span>
                </div>
                <ul>
                  {list.map((s, i) => (
                    <li key={s.id} className="group grid grid-cols-[90px_1fr] gap-6 py-6 border-b border-line" data-reveal style={d(i * 90)}>
                      <span className={`eyebrow ${MARK[s.status].c} pt-1.5`}>{MARK[s.status].word}</span>
                      <div className="min-w-0 transition-transform duration-700 group-hover:translate-x-1.5">
                        <p className="text-xl">{s.label}</p>
                        <p className="mt-1.5 text-taupe leading-relaxed break-words">{s.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                {g === "reverse" && searchLinks.length > 0 && (
                  <div className="mt-5" data-reveal>
                    <p className="text-sm text-taupe italic">
                      {r.reverse.matches.length > 0 ? "Look deeper yourself:" : "Search for copies yourself, with the image already loaded:"}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      {searchLinks.map(([name, href]) => (
                        <a key={name} href={href} target="_blank" rel="nofollow noopener noreferrer" className="btn-line" data-cursor="Search">
                          {name} ↗
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                {g === "reverse" && !publicImage && !r.reverse.configured && (
                  <p className="mt-4 text-sm text-taupe italic">The uploaded image has been deleted (24 h), so manual search links are no longer available.</p>
                )}
                {g === "reverse" && r.reverse.matches.length > 0 && (
                  <ul className="mt-4 grid sm:grid-cols-2 gap-3">
                    {r.reverse.matches.map((mm, i) => (
                      <li key={mm.link} data-reveal style={d(i * 60)}>
                        <a href={mm.link} target="_blank" rel="nofollow noopener noreferrer" className="group flex gap-4 items-center border border-line p-3 hover:bg-cream transition-colors duration-500">
                          {mm.thumbnail && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={mm.thumbnail} alt="" className="h-12 w-12 object-cover" />
                          )}
                          <span className="min-w-0">
                            <span className="block truncate">{mm.title}</span>
                            <span className="block text-sm text-taupe italic truncate">{mm.source ?? new URL(mm.link).hostname}</span>
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>

        <aside className="space-y-14 lg:sticky lg:top-28 self-start" data-reveal style={d(200)}>
          <ShareBox link={link} verdict={r.verdict} score={r.score} />
          <section className="border-t border-ink pt-6">
            <p className="eyebrow">File facts</p>
            <dl className="mt-5 space-y-3">
              {facts.filter(([, val]) => val).map(([k, val]) => (
                <div key={k} className="grid grid-cols-[100px_1fr] gap-3">
                  <dt className="italic text-taupe">{k}</dt>
                  <dd className="break-words">{val}</dd>
                </div>
              ))}
              <div className="grid grid-cols-[100px_1fr] gap-3">
                <dt className="italic text-taupe">SHA-256</dt>
                <dd className="font-mono text-xs break-all text-taupe pt-1">{r.sha256}</dd>
              </div>
            </dl>
            <p className="mt-5 text-sm text-taupe italic">The fingerprint proves which exact file this receipt is about. Any re-save changes it.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
