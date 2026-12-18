import type { C2paSummary, MetadataSummary, Report, Signal, Verdict } from "../types";

const AI_SIZES = new Set([
  "512x512", "768x768", "1024x1024", "2048x2048", "1536x1024", "1024x1536", "1792x1024", "1024x1792",
  "896x1152", "1152x896", "1216x832", "832x1216", "1344x768", "768x1344", "1536x640", "640x1536",
]);

type Inputs = Pick<Report, "c2pa" | "metadata" | "ai" | "reverse" | "history">;

export function buildSignals({ c2pa, metadata, ai, reverse, history }: Inputs): Signal[] {
  const s: Signal[] = [];
  const add = (x: Signal) => s.push(x);

  // --- Provenance (C2PA)
  addC2pa(c2pa, add);

  // --- Metadata
  addMetadata(metadata, c2pa, add);

  // --- AI detector
  if (!ai.configured) {
    add({ id: "ai-off", group: "ai", status: "info", weight: 0, label: "AI-pixel detector not enabled",
      detail: "Add a Sightengine key to score image pixels for synthetic artifacts." });
  } else if (ai.error || ai.score === undefined) {
    add({ id: "ai-err", group: "ai", status: "info", weight: 0, label: "AI detector unavailable", detail: ai.error ?? "No score returned." });
  } else {
    const pct = Math.round(ai.score * 100);
    if (ai.score >= 0.85)
      add({ id: "ai-high", group: "ai", status: "fail", weight: -45, label: `Pixel analysis: ${pct}% likely AI`,
        detail: `${ai.provider} found strong synthetic-image artifacts. Detectors are probabilistic: treat as a strong hint, not proof.` });
    else if (ai.score >= 0.5)
      add({ id: "ai-mid", group: "ai", status: "warn", weight: -20, label: `Pixel analysis: ${pct}% likely AI`,
        detail: `${ai.provider} is uncertain. Heavy filters, upscaling and compression can also trigger this.` });
    else
      add({ id: "ai-low", group: "ai", status: "pass", weight: 10, label: `Pixel analysis: ${pct}% likely AI`,
        detail: `${ai.provider} found no strong synthetic-image artifacts.` });
  }

  // --- Reverse search
  if (!reverse.configured) {
    add({ id: "rev-off", group: "reverse", status: "info", weight: 0, label: "Reverse image search not enabled",
      detail: "Automatic search is off. Use the buttons below to check Google Lens, TinEye, Bing and Yandex for copies of this photo." });
  } else if (reverse.skippedReason || reverse.error) {
    add({ id: "rev-skip", group: "reverse", status: "info", weight: 0, label: "Reverse search skipped", detail: reverse.skippedReason ?? reverse.error! });
  } else if (reverse.matches.length >= 3) {
    add({ id: "rev-many", group: "reverse", status: "fail", weight: -35, label: `Found on ${reverse.matches.length}+ other pages`,
      detail: "The same image is published elsewhere. If this is sold as a ‘new’ listing, rental or profile photo, it is likely recycled." });
  } else if (reverse.matches.length > 0) {
    add({ id: "rev-some", group: "reverse", status: "warn", weight: -15, label: `Found on ${reverse.matches.length} other page${reverse.matches.length > 1 ? "s" : ""}`,
      detail: "Check whether these pages belong to the same seller or creator." });
  } else {
    add({ id: "rev-none", group: "reverse", status: "pass", weight: 10, label: "No exact copies found online", detail: "Google Lens found no exact matches." });
  }

  // --- Our own history
  if (history.timesSeen > 0) {
    add({ id: "seen", group: "history", status: "warn", weight: -10,
      label: `Checked ${history.timesSeen} time${history.timesSeen > 1 ? "s" : ""} before on this site`,
      detail: `This exact file was first checked ${history.firstSeen ? new Date(history.firstSeen).toUTCString() : "earlier"}. Scam photos often get checked by many targets.` });
  }
  return s;
}

function addC2pa(c2pa: C2paSummary, add: (x: Signal) => void) {
  if (!c2pa.present) {
    add({ id: "c2pa-none", group: "provenance", status: "info", weight: 0, label: "No Content Credentials (C2PA)",
      detail: "Most images have none yet, and social sites strip them. Absence is not evidence of fakery." });
    return;
  }
  const by = [c2pa.generator, c2pa.issuer && `signed by ${c2pa.issuer}`].filter(Boolean).join(", ");
  if (c2pa.tampered) {
    add({ id: "c2pa-tampered", group: "provenance", status: "fail", weight: -40, label: "Content Credentials broken",
      detail: `The file carries a C2PA manifest but it failed validation (${c2pa.errors[0] ?? "invalid"}). The image was altered after signing.` });
    return;
  }
  if (c2pa.aiGenerated) {
    add({ id: "c2pa-ai", group: "provenance", status: "fail", weight: -60, label: "Signed as AI-generated",
      detail: `Cryptographic Content Credentials declare this image was created by generative AI${by ? ` (${by})` : ""}.` });
  } else if (c2pa.aiEdited) {
    add({ id: "c2pa-aiedit", group: "provenance", status: "warn", weight: -20, label: "Signed: edited with AI",
      detail: `Content Credentials show generative-AI edits were applied${by ? ` (${by})` : ""}.` });
  } else if (!c2pa.trusted) {
    add({ id: "c2pa-untrusted", group: "provenance", status: "warn", weight: 5, label: "Signed, but signer not on trust list",
      detail: `The Content Credentials are intact${by ? ` (${by})` : ""}, but the certificate isn't from a recognised camera maker or app vendor${c2pa.trustChecked ? "" : " (trust list could not be loaded)"}. Anyone can make a self-signed manifest.` });
  } else if (c2pa.cameraCapture) {
    add({ id: "c2pa-camera", group: "provenance", status: "pass", weight: 60, label: "Signed camera capture",
      detail: `Trusted Content Credentials say this was captured by a physical device${by ? ` (${by})` : ""}.` });
  } else {
    add({ id: "c2pa-valid", group: "provenance", status: "pass", weight: 35, label: "Trusted Content Credentials",
      detail: `A valid C2PA manifest from a trusted signer is attached${by ? ` (${by})` : ""}. Edit history: ${c2pa.actions.join(", ") || "not recorded"}.` });
  }
}

function addMetadata(m: MetadataSummary, c2pa: C2paSummary, add: (x: Signal) => void) {
  if (m.aiSignatures.length) {
    add({ id: "meta-ai", group: "metadata", status: "fail", weight: c2pa.aiGenerated ? -10 : -50, label: "AI generator fingerprint in metadata",
      detail: m.aiSignatures.join("; ") + "." });
  }
  const hasCamera = Boolean(m.make || m.model);
  if (hasCamera) {
    const cam = [m.make, m.model].filter(Boolean).join(" ");
    add({ id: "meta-camera", group: "metadata", status: m.exposure ? "pass" : "info", weight: m.exposure ? 15 : 5,
      label: `Camera: ${cam}`,
      detail: `${m.exposure ? `Exposure ${m.exposure}. ` : ""}${m.takenAt ? `Taken ${m.takenAt.replace("T", " ").slice(0, 19)}. ` : ""}EXIF can be copied or forged, so this is supporting evidence only.` });
  } else if (m.fieldCount === 0) {
    add({ id: "meta-stripped", group: "metadata", status: "warn", weight: -10, label: "Metadata stripped",
      detail: "No EXIF/XMP at all. Normal for screenshots and social-media downloads, but it also hides an image’s origin." });
  } else if (!m.aiSignatures.length) {
    add({ id: "meta-nocam", group: "metadata", status: "info", weight: 0, label: "No camera information",
      detail: `Metadata exists (${m.fieldCount} fields) but names no camera${m.software ? `; software: ${m.software}` : ""}.` });
  }
  if (m.editors.length) {
    add({ id: "meta-edit", group: "metadata", status: "info", weight: -3, label: `Edited in ${m.editors.join(", ")}`,
      detail: "Editing is normal for professional photos; it does not imply fakery." });
  }
  if (m.gps) {
    add({ id: "meta-gps", group: "metadata", status: "info", weight: 3, label: "GPS location embedded",
      detail: `${m.gps.latitude.toFixed(4)}, ${m.gps.longitude.toFixed(4)}. Supports a real capture, and is a privacy risk if you post this file.` });
  }
  if (m.width && m.height && AI_SIZES.has(`${m.width}x${m.height}`) && !hasCamera) {
    add({ id: "meta-size", group: "metadata", status: "warn", weight: -8, label: `Typical AI output size (${m.width}×${m.height})`,
      detail: "Common default resolution of image generators. A weak hint on its own." });
  }
}

export function decide(signals: Signal[], c2pa: C2paSummary): { verdict: Verdict; score: number; headline: string; summary: string } {
  const raw = 50 + signals.reduce((a, b) => a + b.weight, 0);
  const score = Math.max(1, Math.min(99, Math.round(raw)));
  const hard = (id: string) => signals.some((x) => x.id === id);

  let verdict: Verdict;
  if (hard("c2pa-ai") || hard("meta-ai") || hard("ai-high") || hard("rev-many") || hard("c2pa-tampered") || score < 30) verdict = "likely_ai";
  else if (c2pa.present && c2pa.trusted && !c2pa.tampered && !c2pa.aiGenerated && !c2pa.aiEdited && score >= 70) verdict = "verified";
  else verdict = "unverified";

  const headline = {
    verified: "Verified origin",
    unverified: "Unverified: no hard proof either way",
    likely_ai: hard("rev-many") && !hard("c2pa-ai") && !hard("meta-ai") && !hard("ai-high") ? "Likely recycled" : hard("c2pa-tampered") ? "Tampered after signing" : "Likely AI-generated",
  }[verdict];

  const reasons = signals.filter((x) => x.status === (verdict === "verified" ? "pass" : verdict === "likely_ai" ? "fail" : "warn")).map((x) => x.label.charAt(0).toLowerCase() + x.label.slice(1));
  const summary =
    verdict === "verified"
      ? `Cryptographic Content Credentials trace this image to its source${reasons.length ? `: ${reasons.join("; ")}` : ""}.`
      : verdict === "likely_ai"
        ? `Red flags: ${reasons.join("; ")}. Don't pay, send documents or apply based on this image alone.`
        : `There is no cryptographic proof of origin${reasons.length ? `, and ${reasons.join("; ")}` : ""}. Ask the seller or sender for the original file, or a new photo with today's date in it.`;

  return { verdict, score, headline, summary };
}
