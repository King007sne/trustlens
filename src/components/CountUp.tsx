"use client";

import { useEffect, useState } from "react";

/** Counts from 0 to `to`, and fills a sibling bar, with an ease-out curve. */
export function CountUp({ to, ms = 1600 }: { to: number; ms?: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setV(to);
    let raf = 0;
    const start = performance.now() + 250;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      setV(Math.round(to * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <span className="tabular-nums">{v}</span>;
}

export function ScoreBar({ score, tone }: { score: number; tone: string }) {
  const [w, setW] = useState(0);
  useEffect(() => { const t = setTimeout(() => setW(score), 250); return () => clearTimeout(t); }, [score]);
  return (
    <div className="mt-5 h-px bg-line relative">
      <div className={`absolute left-0 -top-px h-[3px] ${tone} transition-[width] duration-[1600ms] ease-[cubic-bezier(.22,1,.36,1)]`} style={{ width: `${w}%` }} />
    </div>
  );
}
