import type { Metadata } from "next";
import "./globals.css";
import { Header } from "@/components/Header";
import { Motion } from "@/components/Motion";
import { BackToTop } from "@/components/BackToTop";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = {
  title: "TrustLens: is this image real?",
  description:
    "Check any image for Content Credentials (C2PA), camera metadata, AI-generator fingerprints and recycled scam photos. Get a shareable Trust Receipt.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <Motion />
        <Header />
        <main className="flex-1">{children}</main>
        <footer className="bg-ink text-ivory">
          <div className="mx-auto max-w-6xl px-6 py-16 grid sm:grid-cols-[1.4fr_1fr_1fr] gap-10">
            <div data-reveal>
              <Logo />
              <p className="mt-4 text-ivory/60 max-w-xs italic">Evidence, not guesses. Look before you pay, rent or reply.</p>
            </div>
            <div data-reveal style={{ ["--d" as string]: "120ms" }}>
              <p className="eyebrow !text-ivory/50">Privacy</p>
              <p className="mt-3 text-ivory/80 text-base">Uploaded images are deleted after 24 hours. Receipts keep only the file fingerprint and findings.</p>
            </div>
            <div data-reveal style={{ ["--d" as string]: "240ms" }}>
              <p className="eyebrow !text-ivory/50">A note</p>
              <p className="mt-3 text-ivory/80 text-base">Signals are evidence, not certainty. Always verify a seller before money changes hands.</p>
            </div>
          </div>
        </footer>
        <BackToTop />
      </body>
    </html>
  );
}
