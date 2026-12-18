"use client";

import { useState } from "react";
import type { Verdict } from "@/lib/types";

export function ShareBox({ link, verdict, score }: { link: string; verdict: Verdict; score: number }) {
  const [copied, setCopied] = useState<string | null>(null);
  const label = verdict === "verified" ? "Verified origin" : verdict === "likely_ai" ? "High risk" : "Unverified";
  const badge = `<a href="${link}" target="_blank" rel="noopener">TrustLens: ${label} · ${score}/100</a>`;

  const copy = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(null), 1600);
  };

  return (
    <section className="border-t border-ink pt-6">
      <p className="eyebrow">Share this receipt</p>
      <p className="mt-3 text-taupe italic">Send it to a buyer, client or editor as proof of what this file is.</p>
      <input
        readOnly
        value={link}
        onFocus={(e) => e.target.select()}
        className="mt-5 w-full bg-transparent border-b border-line py-2 font-mono text-xs outline-none focus:border-ink"
      />
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button onClick={() => copy(link, "link")} className="btn-line !px-3">{copied === "link" ? "Copied" : "Copy link"}</button>
        <button onClick={() => copy(badge, "badge")} className="btn-line !px-3">{copied === "badge" ? "Copied" : "Badge HTML"}</button>
      </div>
    </section>
  );
}
