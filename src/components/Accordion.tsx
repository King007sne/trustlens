"use client";

import { useState } from "react";

export function Accordion({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="border-t border-line">
      {items.map((it, i) => {
        const isOpen = open === i;
        return (
          <div key={it.q} className="border-b border-line" data-reveal style={{ ["--d" as string]: `${i * 90}ms` }}>
            <button
              onClick={() => setOpen(isOpen ? -1 : i)}
              aria-expanded={isOpen}
              className="w-full flex items-center gap-5 py-6 text-left group"
            >
              <span className="relative h-4 w-4 shrink-0" aria-hidden>
                <span className="absolute left-0 top-1/2 h-px w-4 bg-ink" />
                <span className={`absolute left-1/2 top-0 w-px h-4 bg-ink transition-transform duration-500 ${isOpen ? "scale-y-0" : ""}`} />
              </span>
              <span className="text-xl sm:text-2xl transition-transform duration-500 group-hover:translate-x-1.5">{it.q}</span>
            </button>
            <div className={`grid transition-[grid-template-rows] duration-700 ease-[cubic-bezier(.22,1,.36,1)] ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
              <div className="overflow-hidden">
                <p className="pl-9 pb-7 max-w-2xl text-taupe leading-relaxed">{it.a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
