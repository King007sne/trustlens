export type SignalStatus = "pass" | "warn" | "fail" | "info";

export type SignalGroup = "provenance" | "metadata" | "ai" | "reverse" | "history";

export interface Signal {
  id: string;
  group: SignalGroup;
  status: SignalStatus;
  label: string;
  detail: string;
  /** contribution to the trust score (positive = more trustworthy) */
  weight: number;
}

export type Verdict = "verified" | "unverified" | "likely_ai";

export interface C2paSummary {
  present: boolean;
  validationState?: string;
  tampered?: boolean;
  /** signer chains to the C2PA / Content Credentials trust list */
  trusted?: boolean;
  trustChecked?: boolean;
  generator?: string;
  issuer?: string;
  signedAt?: string;
  title?: string;
  digitalSourceTypes: string[];
  actions: string[];
  aiGenerated?: boolean;
  aiEdited?: boolean;
  cameraCapture?: boolean;
  errors: string[];
}

export interface MetadataSummary {
  format: string;
  width?: number;
  height?: number;
  bytes: number;
  make?: string;
  model?: string;
  lens?: string;
  software?: string;
  takenAt?: string;
  gps?: { latitude: number; longitude: number };
  exposure?: string;
  aiSignatures: string[];
  editors: string[];
  fieldCount: number;
}

export interface ReverseMatch {
  title: string;
  link: string;
  source?: string;
  thumbnail?: string;
}

export interface Report {
  id: string;
  createdAt: string;
  expiresImageAt: string;
  source: { kind: "upload" | "url"; name: string; url?: string };
  sha256: string;
  mimeType: string;
  verdict: Verdict;
  score: number;
  headline: string;
  summary: string;
  signals: Signal[];
  c2pa: C2paSummary;
  metadata: MetadataSummary;
  ai: { configured: boolean; score?: number; provider?: string; error?: string };
  reverse: { configured: boolean; matches: ReverseMatch[]; error?: string; skippedReason?: string };
  history: { timesSeen: number; firstSeen?: string };
}
