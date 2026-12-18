"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

const STEPS = ["Reading Content Credentials", "Extracting EXIF & XMP", "Scanning for AI fingerprints", "Searching the web for copies"];
const ACCEPT = ["image/jpeg", "image/png", "image/webp"];

export function Inspector() {
  const router = useRouter();
  const params = useSearchParams();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const autoRan = useRef(false);

  const run = useCallback(
    async (input: File | { url: string }) => {
      setBusy(true);
      setError(null);
      setStep(0);
      const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 900);
      const postJson = (path: string, body: unknown) =>
        fetch(path, { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
      try {
        let res: Response;
        if (input instanceof File) {
          // Ask for a direct-to-storage upload URL; fall back to posting the file to the app.
          const slot = await postJson("/api/upload", { type: input.type, size: input.size });
          const slotJson = await slot.json();
          if (!slot.ok) throw new Error(slotJson.error ?? "Upload failed");
          if (slotJson.mode === "blob") {
            // Vercel Blob client upload; loaded only when needed.
            const { upload } = await import("@vercel/blob/client");
            await upload(slotJson.pathname, input, {
              access: "public",
              handleUploadUrl: "/api/upload/blob",
              clientPayload: slotJson.ticket,
              contentType: input.type,
            });
            res = await postJson("/api/analyze", { uploadId: slotJson.id, name: input.name });
          } else if (slotJson.mode === "presigned") {
            const put = await fetch(slotJson.url, { method: "PUT", body: input, headers: { "Content-Type": input.type } });
            if (!put.ok) throw new Error("Upload failed. Please try again.");
            res = await postJson("/api/analyze", { uploadId: slotJson.id, name: input.name });
          } else {
            const fd = new FormData();
            fd.append("file", input);
            res = await fetch("/api/analyze", { method: "POST", body: fd });
          }
        } else {
          res = await postJson("/api/analyze", input);
        }
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Check failed");
        router.push(`/r/${json.id}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setBusy(false);
      } finally {
        clearInterval(t);
      }
    },
    [router],
  );

  const onFile = useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      if (!ACCEPT.includes(file.type)) return setError("Please use a JPG, PNG or WebP image.");
      if (file.size > 15 * 1024 * 1024) return setError("Image is larger than 15 MB.");
      setPreview(URL.createObjectURL(file));
      run(file);
    },
    [run],
  );

  // Paste a screenshot straight from the clipboard
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (busy) return;
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      if (item) { e.preventDefault(); onFile(item.getAsFile()); }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [busy, onFile]);

  // Deep link from the browser extension: /?url=https://...
  useEffect(() => {
    const u = params.get("url");
    if (u && !autoRan.current) {
      autoRan.current = true;
      setUrl(u);
      setPreview(u);
      run({ url: u });
    }
  }, [params, run]);

  return (
    <div className="bg-ivory border border-line p-4 sm:p-5 shadow-[0_30px_60px_-30px_rgba(29,27,24,0.25)]">
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files?.[0]); }}
        onClick={() => !busy && fileRef.current?.click()}
        role="button"
        tabIndex={0}
        data-cursor={busy ? undefined : "Drop"}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
        className={`group relative border transition-colors duration-700 min-h-72 flex items-center justify-center text-center p-8 overflow-hidden ${
          drag ? "border-ink bg-cream" : "border-line hover:bg-cream/60"
        }`}
      >
        {/* corner ticks */}
        {["left-3 top-3 border-l border-t", "right-3 top-3 border-r border-t", "left-3 bottom-3 border-l border-b", "right-3 bottom-3 border-r border-b"].map((c) => (
          <span key={c} className={`absolute h-4 w-4 border-ink/60 transition-all duration-700 group-hover:h-6 group-hover:w-6 ${c}`} />
        ))}
        {busy ? (
          <div className="flex flex-col sm:flex-row items-center gap-8">
            {preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="" className="h-36 w-36 object-cover grayscale-[30%]" />
            )}
            <ol className="text-left space-y-3">
              {STEPS.map((s, i) => (
                <li key={s} className={`flex items-center gap-3 transition-colors duration-500 ${i <= step ? "text-ink" : "text-taupe/50"}`}>
                  <span className={`h-px transition-all duration-700 bg-current ${i < step ? "w-8" : i === step ? "w-4 animate-pulse" : "w-2"}`} />
                  <span className={i === step ? "italic" : ""}>{s}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <div>
            <p className="display text-3xl sm:text-4xl">
              Drop an <em className="normal-case italic tracking-normal">image</em>
            </p>
            <p className="mt-4 text-taupe">click to browse, or paste a screenshot with Ctrl&nbsp;+&nbsp;V</p>
            <p className="mt-6 eyebrow">JPG · PNG · WebP · up to 15 MB</p>
          </div>
        )}
        <input ref={fileRef} type="file" accept={ACCEPT.join(",")} className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </div>

      <form
        className="mt-4 flex gap-3 items-stretch"
        onSubmit={(e) => { e.preventDefault(); if (url.trim()) { setPreview(url.trim()); run({ url: url.trim() }); } }}
      >
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="…or paste a direct image URL"
          disabled={busy}
          className="flex-1 min-w-0 bg-transparent border-b border-line px-1 py-3 outline-none italic placeholder:text-taupe/70 focus:border-ink transition-colors duration-500"
        />
        <button disabled={busy || !url.trim()} className="btn-line !px-6">
          Check
        </button>
      </form>
      {error && <p className="mt-4 text-oxblood italic border-l-2 border-oxblood pl-3">{error}</p>}
    </div>
  );
}
