import exifr from "exifr";
import type { MetadataSummary } from "../types";
import { AI_GENERATOR_PATTERNS } from "./c2pa";

export function sniffMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

function dimensions(buf: Buffer, mime: string): { width?: number; height?: number } {
  try {
    if (mime === "image/png") return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    if (mime === "image/webp") {
      const chunk = buf.toString("ascii", 12, 16);
      if (chunk === "VP8X") return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      if (chunk === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      if (chunk === "VP8L") {
        const b = buf.readUInt32LE(21);
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
      }
    }
    if (mime === "image/jpeg") {
      let i = 2;
      while (i < buf.length - 9) {
        if (buf[i] !== 0xff) { i++; continue; }
        const marker = buf[i + 1];
        const len = buf.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        i += 2 + len;
      }
    }
  } catch {
    /* ignore */
  }
  return {};
}

/** PNG tEXt / iTXt chunks: where Stable Diffusion UIs, ComfyUI, NovelAI etc. store prompts. */
function pngTextChunks(buf: Buffer): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 8;
  while (i + 8 < buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString("ascii", i + 4, i + 8);
    const data = buf.subarray(i + 8, i + 8 + len);
    if (type === "tEXt" || type === "iTXt") {
      const nul = data.indexOf(0);
      if (nul > 0) {
        const key = data.toString("latin1", 0, nul);
        let val = type === "tEXt" ? data.toString("latin1", nul + 1) : data.toString("utf8", nul + 1);
        if (type === "iTXt") val = val.replace(/^[\x00-\x01][\x00-\xff]?\x00?[^\x00]*\x00[^\x00]*\x00/, "");
        out[key] = val.slice(0, 4000);
      }
    }
    if (type === "IEND") break;
    i += 12 + len;
  }
  return out;
}

const EDITOR_PATTERNS: [RegExp, string][] = [
  [/photoshop/i, "Adobe Photoshop"],
  [/lightroom/i, "Adobe Lightroom"],
  [/gimp/i, "GIMP"],
  [/canva/i, "Canva"],
  [/snapseed/i, "Snapseed"],
  [/picsart/i, "PicsArt"],
  [/affinity/i, "Affinity"],
  [/pixelmator/i, "Pixelmator"],
  [/facetune/i, "Facetune"],
];

function fmtExposure(t: Record<string, unknown>): string | undefined {
  const parts: string[] = [];
  const et = t.ExposureTime as number | undefined;
  if (et) parts.push(et < 1 ? `1/${Math.round(1 / et)}s` : `${et}s`);
  if (t.FNumber) parts.push(`f/${t.FNumber}`);
  if (t.ISO) parts.push(`ISO ${t.ISO}`);
  if (t.FocalLength) parts.push(`${t.FocalLength}mm`);
  return parts.length ? parts.join(" · ") : undefined;
}

export async function readMetadata(buf: Buffer, mime: string): Promise<MetadataSummary> {
  const summary: MetadataSummary = {
    format: mime.replace("image/", "").toUpperCase(),
    bytes: buf.length,
    ...dimensions(buf, mime),
    aiSignatures: [],
    editors: [],
    fieldCount: 0,
  };

  let tags: Record<string, unknown> = {};
  try {
    tags =
      (await exifr.parse(buf, {
        tiff: true, exif: true, gps: true, xmp: true, iptc: true, icc: false, jfif: false, ihdr: false,
        mergeOutput: true, translateValues: true, reviveValues: true,
      })) ?? {};
  } catch {
    /* unreadable metadata */
  }
  summary.fieldCount = Object.keys(tags).length;
  summary.make = tags.Make as string | undefined;
  summary.model = tags.Model as string | undefined;
  summary.lens = (tags.LensModel as string | undefined) ?? undefined;
  summary.software = (tags.Software as string | undefined) ?? (tags.CreatorTool as string | undefined);
  const taken = (tags.DateTimeOriginal ?? tags.CreateDate) as Date | string | undefined;
  if (taken) summary.takenAt = taken instanceof Date ? taken.toISOString() : String(taken);
  if (typeof tags.latitude === "number" && typeof tags.longitude === "number") {
    summary.gps = { latitude: tags.latitude, longitude: tags.longitude };
  }
  summary.exposure = fmtExposure(tags);

  const ai = new Set<string>();
  const editors = new Set<string>();

  // IPTC / XMP digital source type (Google, Meta, OpenAI, Adobe write this)
  const tagText = JSON.stringify(tags, (_k, v) => (typeof v === "bigint" ? String(v) : v));
  if (/trainedAlgorithmicMedia/i.test(tagText)) ai.add("IPTC DigitalSourceType = trainedAlgorithmicMedia (AI-generated)");
  else if (/compositeWithTrainedAlgorithmicMedia/i.test(tagText)) ai.add("IPTC DigitalSourceType = composite with AI");

  const softwareish = [summary.software, tags.Credit, tags.Artist, tags.ImageDescription, tags.UserComment, tags.Creator]
    .filter(Boolean)
    .join(" ");
  for (const [re, name] of AI_GENERATOR_PATTERNS) if (re.test(softwareish)) ai.add(`Software tag mentions ${name}`);
  for (const [re, name] of EDITOR_PATTERNS) if (re.test(softwareish)) editors.add(name);

  // PNG text chunks
  if (mime === "image/png") {
    const chunks = pngTextChunks(buf);
    const keys = Object.keys(chunks);
    summary.fieldCount += keys.length;
    if (chunks.parameters && /steps:\s*\d+[\s\S]*sampler:/i.test(chunks.parameters))
      ai.add("PNG 'parameters' chunk with diffusion settings (Automatic1111 / Forge)");
    if (chunks.workflow || (chunks.prompt && /class_type/.test(chunks.prompt))) ai.add("Embedded ComfyUI workflow");
    if (chunks.Software && /novelai/i.test(chunks.Software)) ai.add("NovelAI software chunk");
    if (chunks.invokeai_metadata || chunks["sd-metadata"]) ai.add("InvokeAI generation metadata");
    if (chunks.Software && !summary.software) summary.software = chunks.Software;
    const all = Object.values(chunks).join(" ");
    for (const [re, name] of AI_GENERATOR_PATTERNS) if (re.test(all)) ai.add(`PNG text mentions ${name}`);
  }

  // Raw byte scan of header/trailer for signatures exifr does not surface
  const head = buf.toString("latin1", 0, Math.min(buf.length, 262144));
  const tail = buf.length > 262144 ? buf.toString("latin1", Math.max(262144, buf.length - 65536)) : "";
  const raw = head + tail;
  if (/Midjourney/i.test(raw)) ai.add("File contains a Midjourney signature");
  if (/Stable Diffusion|stable-diffusion/i.test(raw)) ai.add("File contains a Stable Diffusion signature");
  if (/Made with Google AI|SynthID/i.test(raw)) ai.add("Google AI / SynthID disclosure label");
  if (/DALL[·-]?E/.test(raw)) ai.add("File contains a DALL·E signature");

  summary.aiSignatures = [...ai];
  summary.editors = [...editors];
  return summary;
}
