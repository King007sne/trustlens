"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "./Logo";

export function Header() {
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let last = scrollY;
    const onScroll = () => {
      const y = scrollY;
      setScrolled(y > 20);
      setHidden(y > 160 && y > last);
      last = y;
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`site-header fixed inset-x-0 top-0 z-40 ${hidden ? "is-hidden" : ""} ${
        scrolled ? "bg-ivory/90 backdrop-blur border-b border-line" : "bg-transparent"
      }`}
    >
      <nav className="mx-auto max-w-6xl px-6 h-20 flex items-center justify-between">
        <Link href="/" className="text-ink"><Logo /></Link>
        <div className="flex items-center gap-8 eyebrow !text-ink">
          <Link href="/#how" className="link-draw hidden sm:inline">Method</Link>
          <Link href="/#questions" className="link-draw hidden sm:inline">Questions</Link>
          <Link href="/#pricing" className="link-draw">Pricing</Link>
        </div>
      </nav>
    </header>
  );
}
