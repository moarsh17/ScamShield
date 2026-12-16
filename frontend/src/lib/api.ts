// API client for the FastAPI backend. Shapes follow docs/contract.md exactly.

export type Bilingual = { en: string; hi: string };
export type Verdict = "scam" | "suspicious" | "low_risk" | "not_sure";
export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type CommunityStatus = "none" | "seen" | "community" | "confirmed";
export type TargetType = "upi_id" | "phone" | "sender_header" | "url";
export type Channel = "sms" | "whatsapp" | "call" | "qr" | "collect" | "other";
export type ScamTypeId =
  | "fake_kyc"
  | "bill_disconnection"
  | "refund_scan"
  | "prize_lottery"
  | "mistaken_credit"
  | "otp_remote_access"
  | "impersonation"
  | "family_impersonation"
  | "none";

export type Flag = Bilingual & { id: string; severity: Severity; weight: number; evidence: string };

export type UpiInfo = {
  scheme: string;
  payee_vpa: string | null;
  payee_name: string | null;
  payee_name_verified: boolean;
  amount: number | null;
  currency: string | null;
  note: string | null;
  merchant_code: string | null;
  is_merchant: boolean;
  psp: { handle: string | null; app: string | null; known: boolean };
};

export type CheckResult = {
  check_id: string;
  score: number;
  verdict: Verdict;
  confidence: "high" | "medium" | "low";
  scam_type: Bilingual & { id: ScamTypeId };
  flags: Flag[];
  action: Bilingual;
  explanation: Bilingual;
  upi: UpiInfo | null;
  targets: { type: TargetType; value: string; community_status: CommunityStatus; reports: number }[];
  extracted: { qr_text: string | null; ocr_text: string | null };
  timing_ms: { engine: number; ocr: number | null; total: number };
  pack_version: string;
};

export type TextCheck = { kind: "text"; text: string; sender?: string; channel?: Channel };
export type UpiCheck = {
  kind: "upi";
  upi_id: string;
  amount?: number;
  note?: string;
  request_type?: "collect" | "pay";
};
export type QrTextCheck = { kind: "qr_text"; qr_text: string; context_text?: string };
export type CheckBody = TextCheck | UpiCheck | QrTextCheck;

export type ImageCheck = {
  file: Blob;
  kind: "qr" | "screenshot";
  context_text?: string;
  sender?: string;
  filename?: string;
};

export type Sample = {
  id: string;
  title: string;
  description: string;
  kind: "text" | "upi" | "qr_text" | "qr" | "screenshot";
  payload: Record<string, unknown>;
  image_url: string | null;
  expected: { verdict: Verdict; scam_type: ScamTypeId | null };
};

export type Health = {
  status: string;
  db: "ok" | "error";
  mock_ai: boolean;
  pack_version: string;
  app_name: string;
};

export type ReportBody = {
  target_type: TargetType;
  target_value: string;
  scam_type: ScamTypeId;
  flags: string[];
  channel: Channel;
  consent: boolean;
};

export type ReportResponse = {
  report_id: string;
  counted: boolean;
  reason: "already_reported_from_this_device" | "same_network_today" | "allowlisted_official_id" | null;
  target: {
    type: TargetType;
    value: string;
    status: CommunityStatus;
    reports: number;
    distinct_devices: number;
    first_seen: string | null;
  };
};

export type Dashboard = {
  generated_at: string;
  includes_sample_data: boolean;
  totals: { reports_today: number; checks_today: number; check_p95_ms: number | null };
  top_scam_types: (Bilingual & { id: ScamTypeId; count: number })[];
  new_targets_today: {
    type: TargetType;
    display: string;
    masked: boolean;
    status: CommunityStatus;
    reports: number;
    first_seen: string;
  }[];
  recent_reports: { at: string; scam_type: ScamTypeId; target_display: string }[];
};

export type ExplainResult = {
  score_before: number;
  score_after: number;
  verdict_before: Verdict;
  verdict_after: Verdict;
  ai_flags: Flag[];
  explanation: Bilingual;
  model: string | null;
  ai_status: "ok" | "unavailable" | "mock";
  timing_ms: Record<string, number | null>;
};

export type FeedbackKind = "false_positive" | "missed_scam";
export const FEEDBACK_REASONS: Record<FeedbackKind, readonly string[]> = {
  false_positive: ["known_sender", "known_person", "real_shop", "expected", "other"],
  missed_scam: ["lost_money", "asked_pin_otp", "fake_org", "other"],
};
export type InputKind = "text" | "upi" | "qr_text" | "qr_image" | "screenshot";

export type FeedbackBody = {
  check_id: string;
  kind: FeedbackKind;
  reason: string;
  input_kind: InputKind;
  verdict: Verdict;
  score: number;
  scam_type: ScamTypeId;
  flags: string[];
  ai_score?: number | null;
  pack_version: string;
  target_type?: "upi_id" | "sender_header" | null;
  target_value?: string | null;
  consent: boolean;
};

export type ReviewStatus = "open" | "accepted" | "rejected";
export type ReviewItem = {
  id: string;
  created_at: string;
  kind: FeedbackKind;
  reason: string;
  input_kind: InputKind;
  verdict: Verdict;
  score: number;
  scam_type: ScamTypeId;
  flags: string[];
  ai_score: number | null;
  pack_version: string;
  target_type: "upi_id" | "sender_header" | null;
  target_value: string | null;
  status: ReviewStatus;
  reviewer_note: string | null;
  reviewed_at: string | null;
};
export type ReviewList = {
  summary: { open: number; accepted: number; rejected: number; false_positive: number; missed_scam: number };
  flag_stats: { flag: string; false_positive: number; missed_scam: number; accepted: number }[];
  items: ReviewItem[];
  current_pack_version: string;
};
export type PackRule = { id: string; weight: number; severity: Severity };

// ------------------------------------------------------------------ config

const API_KEY = "api_base_url";
const DEVICE_KEY = "device_id";
export const DEFAULT_API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

/** API base URL: a /lab override in localStorage wins over NEXT_PUBLIC_API_URL. */
export function apiBase(): string {
  if (typeof window === "undefined") return DEFAULT_API;
  return (localStorage.getItem(API_KEY) || DEFAULT_API).replace(/\/$/, "");
}

export function setApiBase(url: string | null) {
  if (url) localStorage.setItem(API_KEY, url.replace(/\/$/, ""));
  else localStorage.removeItem(API_KEY);
}

/** Random per-browser device ID (plan section 9). Created on first use, never in render. */
export function deviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

export function resetDeviceId(): string {
  const id = crypto.randomUUID();
  localStorage.setItem(DEVICE_KEY, id);
  return id;
}

export function assetUrl(path: string) {
  return /^https?:/.test(path) ? path : apiBase() + path;
}

// ------------------------------------------------------------------ fetch

export class ApiError extends Error {
  constructor(
    public status: number,
    public detail: string,
  ) {
    super(detail);
  }
}

/** Full record of one call, used by /lab. */
export type CallRecord<T = unknown> = {
  method: string;
  url: string;
  requestBody: unknown;
  status: number;
  ok: boolean;
  data: T | null;
  detail: string | null;
  roundTripMs: number;
  headers: Record<string, string>;
};

async function call<T>(
  method: string,
  path: string,
  opts: { json?: unknown; form?: FormData; device?: boolean; headers?: Record<string, string> } = {},
): Promise<CallRecord<T>> {
  const url = apiBase() + path;
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  if (opts.json !== undefined) headers["Content-Type"] = "application/json";
  if (opts.device) headers["X-Device-Id"] = deviceId();
  const t0 = performance.now();
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: opts.form ?? (opts.json !== undefined ? JSON.stringify(opts.json) : undefined),
    });
  } catch {
    return {
      method,
      url,
      requestBody: opts.json ?? formToObject(opts.form),
      status: 0,
      ok: false,
      data: null,
      detail: "Can't reach the server. It may be waking up — try again in a few seconds.",
      roundTripMs: performance.now() - t0,
      headers: {},
    };
  }
  const roundTripMs = performance.now() - t0;
  let data: unknown = null;
  let detail: string | null = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    const d = (data as { detail?: unknown })?.detail;
    detail = typeof d === "string" ? d : JSON.stringify(d ?? data ?? res.statusText);
  }
  const h: Record<string, string> = {};
  res.headers.forEach((v, k) => (h[k] = v));
  return {
    method,
    url,
    requestBody: opts.json ?? formToObject(opts.form),
    status: res.status,
    ok: res.ok,
    data: res.ok ? (data as T) : null,
    detail,
    roundTripMs,
    headers: h,
  };
}

function formToObject(form?: FormData) {
  if (!form) return undefined;
  const o: Record<string, string> = {};
  form.forEach((v, k) => {
    o[k] = typeof v === "string" ? v : `<file ${(v as File).name || "blob"} ${v.size} bytes>`;
  });
  return o;
}

function unwrap<T>(r: CallRecord<T>): T {
  if (!r.ok || r.data === null) throw new ApiError(r.status, r.detail || "Something went wrong.");
  return r.data;
}

function imageForm(img: ImageCheck) {
  const form = new FormData();
  form.append("file", img.file, img.filename || "image.png");
  form.append("kind", img.kind);
  if (img.context_text) form.append("context_text", img.context_text);
  if (img.sender) form.append("sender", img.sender);
  return form;
}

export const raw = {
  health: () => call<Health>("GET", "/health"),
  samples: () => call<Sample[]>("GET", "/samples"),
  check: (body: CheckBody) => call<CheckResult>("POST", "/check", { json: body }),
  checkImage: (img: ImageCheck) => call<CheckResult>("POST", "/check/image", { form: imageForm(img) }),
  explain: (body: CheckBody) => call<ExplainResult>("POST", "/explain", { json: body }),
  report: (body: ReportBody) => call<ReportResponse>("POST", "/reports", { json: body, device: true }),
  deleteMe: () => call<{ deleted_reports: number; deleted_feedback?: number }>("DELETE", "/me", { device: true }),
  feedback: (body: FeedbackBody) => call<{ feedback_id: string; duplicate: boolean }>("POST", "/feedback", { json: body, device: true }),
  review: (token: string, status?: ReviewStatus) =>
    call<ReviewList>("GET", `/review${status ? `?status=${status}` : ""}`, { headers: { "X-Admin-Token": token } }),
  reviewUpdate: (token: string, id: string, status: ReviewStatus, note?: string) =>
    call<ReviewItem>("PATCH", `/review/${encodeURIComponent(id)}`, { json: { status, note: note || null }, headers: { "X-Admin-Token": token } }),
  dashboard: () => call<Dashboard>("GET", "/dashboard"),
  pack: (etag?: string) =>
    call<Record<string, unknown>>("GET", "/pack", { headers: etag ? { "If-None-Match": etag } : {} }),
  demoReset: () => call<{ status: string }>("POST", "/demo/reset"),
};

export const api = {
  health: async () => unwrap(await raw.health()),
  samples: async () => unwrap(await raw.samples()),
  check: async (b: CheckBody) => unwrap(await raw.check(b)),
  checkImage: async (i: ImageCheck) => unwrap(await raw.checkImage(i)),
  report: async (b: ReportBody) => unwrap(await raw.report(b)),
  deleteMe: async () => unwrap(await raw.deleteMe()),
  explain: async (b: CheckBody) => unwrap(await raw.explain(b)),
  feedback: async (b: FeedbackBody) => unwrap(await raw.feedback(b)),
  review: async (token: string, status?: ReviewStatus) => unwrap(await raw.review(token, status)),
  reviewUpdate: async (token: string, id: string, status: ReviewStatus, note?: string) =>
    unwrap(await raw.reviewUpdate(token, id, status, note)),
  packRules: async () => (unwrap(await raw.pack())["rules"] as PackRule[]) ?? [],
  dashboard: async () => unwrap(await raw.dashboard()),
};

/** Fetch a sample's image from the API (for kind "qr" samples). */
export async function fetchSampleImage(imageUrl: string): Promise<Blob> {
  const res = await fetch(assetUrl(imageUrl));
  if (!res.ok) throw new ApiError(res.status, "Couldn't load the sample image.");
  return res.blob();
}

/** Run one sample end to end through the right endpoint. */
export async function runSample(s: Sample): Promise<CallRecord<CheckResult>> {
  if (s.kind === "qr" || s.kind === "screenshot") {
    const file = await fetchSampleImage(s.image_url!);
    return raw.checkImage({
      file,
      kind: s.kind,
      context_text: (s.payload.context_text as string) || undefined,
      sender: (s.payload.sender as string) || undefined,
      filename: s.image_url!.split("/").pop(),
    });
  }
  return raw.check(s.payload as CheckBody);
}

/** Score after each weighted flag: 100 × (1 − Π(1 − w)). Info flags (w = 0) are skipped. */
export function scoreSteps(flags: Flag[]) {
  let keep = 1;
  return flags
    .filter((f) => f.weight > 0)
    .map((f) => {
      keep *= 1 - f.weight;
      return { flag: f, running: Math.round(100 * (1 - keep)) };
    });
}
