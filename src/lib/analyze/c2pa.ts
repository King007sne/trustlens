import type { C2paSummary } from "../types";
import { getTrustLists } from "./trust";

/** IPTC digital source types that indicate generative AI. */
const AI_SOURCE_TYPES = [
  "trainedAlgorithmicMedia",
  "compositeWithTrainedAlgorithmicMedia",
  "algorithmicMedia",
  "compositeSynthetic",
];
const CAMERA_SOURCE_TYPES = ["digitalCapture", "computationalCapture", "negativeFilm", "positiveFilm", "print"];

/** Known generative-AI products that sign C2PA manifests. */
export const AI_GENERATOR_PATTERNS: [RegExp, string][] = [
  [/openai|dall[-·\s]?e|chatgpt|sora/i, "OpenAI"],
  [/firefly/i, "Adobe Firefly"],
  [/imagen|gemini|google\s*ai|synthid/i, "Google AI"],
  [/midjourney/i, "Midjourney"],
  [/stable[\s-]?diffusion|stability\s*ai|sdxl/i, "Stable Diffusion"],
  [/bing\s*image\s*creator|microsoft\s*designer|copilot/i, "Microsoft Designer / Bing"],
  [/meta\s*ai|imagine\s*with\s*meta/i, "Meta AI"],
  [/ideogram/i, "Ideogram"],
  [/leonardo\.?ai/i, "Leonardo.ai"],
  [/runway/i, "Runway"],
  [/black\s*forest|flux\.?1|\bflux\b/i, "FLUX"],
  [/grok|aurora/i, "xAI Grok"],
  [/comfyui/i, "ComfyUI"],
  [/novelai/i, "NovelAI"],
];

const TAMPER_CODE = /mismatch|invalid|missing|malformed|revoked|expired|failure/i;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

function sourceTypeName(uri: string): string {
  return uri.split("/").pop() || uri;
}

export async function readC2pa(buffer: Buffer, mimeType: string): Promise<C2paSummary> {
  const summary: C2paSummary = { present: false, digitalSourceTypes: [], actions: [], errors: [] };
  let reader: Any;
  const trust = await getTrustLists();
  summary.trustChecked = Boolean(trust);
  try {
    const { Reader, Context } = await import("@contentauth/c2pa-node");
    const context = trust
      ? new Context({
          verify: { verifyTrust: true },
          trust: { verifyTrustList: true, trustAnchors: trust.anchors, ...(trust.allowed ? { allowedList: trust.allowed } : {}) },
        })
      : undefined;
    reader = await Reader.fromAsset({ buffer, mimeType }, context);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // A malformed / partially stripped manifest still tells us something.
    if (/jumbf|manifest|claim|c2pa/i.test(msg)) {
      summary.present = true;
      summary.tampered = true;
      summary.errors.push(msg);
    } else {
      summary.errors.push(`C2PA reader error: ${msg}`);
    }
    return summary;
  }
  if (!reader) return summary;

  summary.present = true;
  let store: Any = {};
  try {
    const raw = reader.json();
    store = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    /* ignore */
  }
  let active: Any = null;
  try {
    active = reader.getActive?.() ?? null;
  } catch {
    /* ignore */
  }
  if (!active && store?.active_manifest && store?.manifests) active = store.manifests[store.active_manifest];

  summary.validationState = store?.validation_state;
  const statuses: Any[] = [
    ...(store?.validation_status ?? []),
    ...(store?.validation_results?.activeManifest?.failure ?? []),
  ];
  const failures = statuses.filter((s) => TAMPER_CODE.test(String(s?.code ?? "")) && !/untrusted/i.test(String(s?.code)));
  if (failures.length || /invalid/i.test(String(summary.validationState ?? ""))) {
    summary.tampered = true;
    for (const f of failures) summary.errors.push(`${f.code}${f.explanation ? `: ${f.explanation}` : ""}`);
  } else {
    summary.tampered = false;
  }
  summary.trusted =
    summary.trustChecked === true && !summary.tampered &&
    (summary.validationState
      ? /^trusted$/i.test(String(summary.validationState))
      : !statuses.some((s) => /untrusted/i.test(String(s?.code ?? ""))));

  if (active) {
    const gi = active.claim_generator_info?.[0];
    summary.generator = gi?.name ? `${gi.name}${gi.version ? ` ${gi.version}` : ""}` : active.claim_generator;
    summary.issuer = active.signature_info?.issuer ?? active.signature_info?.common_name;
    summary.signedAt = active.signature_info?.time;
    summary.title = active.title;

    for (const a of active.assertions ?? []) {
      if (!String(a?.label ?? "").startsWith("c2pa.actions")) continue;
      for (const act of a?.data?.actions ?? []) {
        if (act?.action) summary.actions.push(String(act.action).replace(/^c2pa\./, ""));
        const dst = act?.digitalSourceType ?? act?.parameters?.digitalSourceType;
        if (dst) summary.digitalSourceTypes.push(sourceTypeName(String(dst)));
        const agent = typeof act?.softwareAgent === "string" ? act.softwareAgent : act?.softwareAgent?.name;
        if (agent && !summary.generator) summary.generator = agent;
      }
    }
  }
  summary.actions = [...new Set(summary.actions)];
  summary.digitalSourceTypes = [...new Set(summary.digitalSourceTypes)];

  const signerText = `${summary.generator ?? ""} ${summary.issuer ?? ""}`;
  const aiByType = summary.digitalSourceTypes.some((t) => AI_SOURCE_TYPES.includes(t));
  const aiByGenerator = AI_GENERATOR_PATTERNS.some(([re]) => re.test(signerText)) &&
    // Adobe Photoshop / Lightroom sign too: only Firefly-specific strings count for Adobe.
    !/photoshop|lightroom/i.test(signerText);
  summary.aiGenerated =
    summary.digitalSourceTypes.some((t) => t === "trainedAlgorithmicMedia" || t === "algorithmicMedia") ||
    (aiByGenerator && !summary.digitalSourceTypes.some((t) => CAMERA_SOURCE_TYPES.includes(t)));
  summary.aiEdited = !summary.aiGenerated && aiByType;
  summary.cameraCapture = summary.digitalSourceTypes.some((t) => CAMERA_SOURCE_TYPES.includes(t));
  return summary;
}
