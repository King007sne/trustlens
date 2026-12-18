"use client";

import { useEffect, useState } from "react";

export function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(scrollY > 700);
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);
  return (
    <button
      onClick={() => scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Back to top"
      className={`fixed right-6 bottom-6 z-30 flex flex-col items-center gap-1 text-ink transition-all duration-700 ${
        show ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 pointer-events-none"
      }`}
    >
      <Star className="spin-slow" />
      <span className="text-[0.62rem] tracking-[0.25em] uppercase">Top</span>
    </button>
  );
}

export function Star({ className = "", size = 22 }: { className?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="0.9" className={className} aria-hidden>
      {[0, 30, 60, 90, 120, 150].map((a) => (
        <ellipse key={a} cx="12" cy="12" rx="2.2" ry="10" transform={`rotate(${a} 12 12)`} />
      ))}
    </svg>
  );
}
