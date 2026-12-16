"use client";

import { Suspense, use, useEffect, useRef, useState } from "react";
import { browser } from "react-dom";
import { ResultCard } from "@/components/result-card";
import type { CallRecord, CheckBody, CheckResult, ExplainResult, Health, Sample } from "@/lib/api";
import {
  DEFAULT_API,
  apiBase,
  deviceId,
  raw,
  resetDeviceId,
  runSample,
  scoreSteps,
  setApiBase,
} from "@/lib/api";

// /lab: our backend test bench. Not linked from the judge UI.

type Entry = { id: number; label: string; at: string; rec: CallRecord };
type Tab = "text" | "upi" | "qr_text" | "image" | "report" | "other";

let seq = 0;

function Win({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`win ${className}`}>
      <div className="title">
        <span>{title}</span>
        <span className="x" aria-hidden>
          ×
        </span>
      </div>
      <div className="body">{children}</div>
    </section>
  );
}

function Group({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <div className="group">
      <span className="legend">{legend}</span>
      {children}
    </div>
  );
}

function q(s: string) {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

function curlFor(rec: CallRecord) {
  const parts = [`curl -X ${rec.method} ${q(rec.url)}`];
  if (rec.url.endsWith("/reports") || rec.url.endsWith("/me")) parts.push(`-H ${q("X-Device-Id: " + deviceId())}`);
  const body = rec.requestBody as Record<string, string> | undefined;
  if (body && typeof body === "object") {
    const isForm = Object.values(body).some((v) => typeof v === "string" && v.startsWith("<file "));
    if (isForm) {
      for (const [k, v] of Object.entries(body)) parts.push(k === "file" ? `-F file=@image.png` : `-F ${q(`${k}=${v}`)}`);
    } else {
      parts.push(`-H 'Content-Type: application/json'`, `-d ${q(JSON.stringify(body))}`);
    }
  }
  return parts.join(" \\\n  ");
}

function Json({ v }: { v: unknown }) {
  return (
    <pre className="sunken mono max-h-[420px] overflow-auto p-2 whitespace-pre-wrap break-all">
      {typeof v === "string" ? v : JSON.stringify(v, null, 2)}
    </pre>
  );
}

function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      className="btn"
      onClick={() => {
        navigator.clipboard.writeText(text);
        setOk(true);
        setTimeout(() => setOk(false), 1200);
      }}
    >
      {ok ? "Copied" : label}
    </button>
  );
}

function isCheck(d: unknown): d is CheckResult {
  return !!d && typeof d === "object" && "verdict" in d && "flags" in d && "check_id" in d;
}

function isExplain(d: unknown): d is ExplainResult {
  return !!d && typeof d === "object" && "score_before" in d && "ai_flags" in d;
}

// ------------------------------------------------------------------ output

function Output({ e, expected }: { e: Entry; expected?: Sample["expected"] }) {
  const { rec } = e;
  const d = rec.data;
  const check = isCheck(d) ? d : null;
  const explain = isExplain(d) ? d : null;
  const steps = check ? scoreSteps(check.flags) : [];
  const serverTotal = check?.timing_ms.total ?? null;
  const pass = expected && check
    ? check.verdict === expected.verdict && (!expected.scam_type || check.scam_type.id === expected.scam_type)
    : null;

  return (
    <div className="space-y-2">
      {/* 11. Errors first */}
      {!rec.ok && (
        <div className="err">
          <b>HTTP {rec.status || "network error"}</b> · {rec.detail}
        </div>
      )}

      {/* 1. Summary */}
      <Group legend="1 · Summary">
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <span>
            <b>{rec.method}</b> {rec.url.replace(apiBase(), "")}
          </span>
          <span>
            status <b>{rec.status}</b>
          </span>
          {check && (
            <>
              <span>
                score <b>{check.score}</b>
              </span>
              <span>
                verdict <b>{check.verdict}</b>
              </span>
              <span>
                confidence <b>{check.confidence}</b>
              </span>
              <span>
                scam_type <b>{check.scam_type.id}</b>
              </span>
            </>
          )}
          {explain && (
            <span>
              AI <b>{explain.ai_status}</b> · {explain.score_before} → <b>{explain.score_after}</b> ({explain.verdict_before} →{" "}
              {explain.verdict_after})
            </span>
          )}
          {pass !== null && (
            <span className={pass ? "pass px-1" : "fail px-1"}>
              expected {expected!.verdict}
              {expected!.scam_type ? ` / ${expected!.scam_type}` : ""} → <b>{pass ? "PASS" : "FAIL"}</b>
            </span>
          )}
        </div>
      </Group>

      {check && (
        <>
          {/* 2. Rendered card */}
          <Group legend="2 · Result card (as judges see it)">
            <div className="sunken preview bg-background p-4 text-foreground">
              <ResultCard r={check} compact />
            </div>
          </Group>

          {/* 3 + 4. Flags and score math */}
          <Group legend="3 · Flags + 4 · score math  100×(1−Π(1−w))">
            <div className="overflow-auto">
              <table className="grid">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>id</th>
                    <th>sev</th>
                    <th>w</th>
                    <th>1−w</th>
                    <th>running</th>
                    <th>evidence</th>
                    <th>en</th>
                    <th>hi</th>
                  </tr>
                </thead>
                <tbody>
                  {check.flags.map((f, i) => {
                    const s = steps.find((x) => x.flag.id === f.id);
                    return (
                      <tr key={f.id}>
                        <td>{i + 1}</td>
                        <td className="mono">{f.id}</td>
                        <td>{f.severity}</td>
                        <td className="mono">{f.weight.toFixed(2)}</td>
                        <td className="mono">{f.weight > 0 ? (1 - f.weight).toFixed(2) : "—"}</td>
                        <td className="mono">{s ? s.running : "—"}</td>
                        <td className="mono">{f.evidence}</td>
                        <td>{f.en}</td>
                        <td lang="hi">{f.hi}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mono mt-1">
              {steps.length
                ? `100 × (1 − ${steps.map((s) => (1 - s.flag.weight).toFixed(2)).join(" × ")}) = ${steps[steps.length - 1].running}`
                : "no weighted flags → 0"}
              {steps.length > 0 && check.score !== steps[steps.length - 1].running && ` → API score ${check.score} (capped / overridden)`}
            </p>
            <p className="mt-1">
              action: <b>{check.action.en}</b> · <span lang="hi">{check.action.hi}</span>
            </p>
            <p>
              explanation: {check.explanation.en} · <span lang="hi">{check.explanation.hi}</span>
            </p>
          </Group>

          {/* 5. Targets */}
          <Group legend="5 · Targets + community status">
            {check.targets.length ? (
              <table className="grid">
                <tbody>
                  {check.targets.map((t) => (
                    <tr key={t.type + t.value}>
                      <td>{t.type}</td>
                      <td className="mono">{t.value}</td>
                      <td>{t.community_status}</td>
                      <td>{t.reports} reports</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <i>none</i>
            )}
          </Group>

          {/* 6. UPI */}
          <Group legend="6 · UPI parse">{check.upi ? <Json v={check.upi} /> : <i>null</i>}</Group>

          {/* 7. Extracted */}
          <Group legend="7 · Extracted">
            <div className="mono">qr_text: {check.extracted.qr_text ?? "null"}</div>
            <div className="mono whitespace-pre-wrap">ocr_text: {check.extracted.ocr_text ?? "null"}</div>
          </Group>
        </>
      )}

      {explain && (
        <Group legend="AI flags (/explain)">
          {explain.ai_flags.length ? <Json v={explain.ai_flags} /> : <i>none</i>}
          <p className="mt-1">model: {explain.model ?? "—"}</p>
        </Group>
      )}

      {/* 8. Timing */}
      <Group legend="8 · Timing (ms)">
        <table className="grid mono">
          <tbody>
            <tr>
              <th>engine</th>
              <td>{check ? check.timing_ms.engine : "—"}</td>
              <th>ocr</th>
              <td>{check?.timing_ms.ocr ?? "—"}</td>
              <th>server total</th>
              <td>{serverTotal ?? "—"}</td>
              <th>browser round-trip</th>
              <td>
                <b>{rec.roundTripMs.toFixed(1)}</b>
              </td>
              <th>network ≈</th>
              <td>{serverTotal != null ? (rec.roundTripMs - serverTotal).toFixed(1) : "—"}</td>
            </tr>
          </tbody>
        </table>
      </Group>

      {/* 9. Request */}
      <Group legend="9 · Request">
        <div className="mb-1 flex gap-2">
          <Copy text={curlFor(rec)} label="Copy as curl" />
          <Copy text={JSON.stringify(rec.requestBody ?? null, null, 2)} label="Copy body" />
        </div>
        <Json v={rec.requestBody ?? "(no body)"} />
      </Group>

      {/* 10. Raw */}
      <Group legend="10 · Raw response">
        <details>
          <summary className="cursor-pointer">
            JSON ({rec.status}) · headers: etag {rec.headers["etag"] ?? "—"}
          </summary>
          <div className="mt-1 mb-1">
            <Copy text={JSON.stringify(d ?? rec.detail, null, 2)} />
          </div>
          <Json v={d ?? { detail: rec.detail }} />
        </details>
      </Group>
    </div>
  );
}

// ------------------------------------------------------------------ page

export default function LabPage() {
  return (
    <Suspense fallback={<p className="p-4">Loading lab…</p>}>
      <Lab />
    </Suspense>
  );
}

function Lab() {
  // Browser-only: reads localStorage for the API URL and device ID.
  use(browser("The lab reads localStorage."));
  const [base, setBase] = useState(apiBase);
  const [dev, setDev] = useState(deviceId);
  const [health, setHealth] = useState<CallRecord<Health> | null>(null);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [expectedFor, setExpectedFor] = useState<Record<number, Sample["expected"]>>({});
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("text");
  const [grid, setGrid] = useState<{ s: Sample; rec: CallRecord<CheckResult> | null; entry?: number }[] | null>(null);

  // inputs
  const [text, setText] = useState("");
  const [sender, setSender] = useState("");
  const [channel, setChannel] = useState("");
  const [upiId, setUpiId] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [reqType, setReqType] = useState<"pay" | "collect">("pay");
  const [qrText, setQrText] = useState("");
  const [ctx, setCtx] = useState("");
  const [imgKind, setImgKind] = useState<"qr" | "screenshot">("qr");
  const [imgCtx, setImgCtx] = useState("");
  const [imgSender, setImgSender] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [reportBody, setReportBody] = useState(
    JSON.stringify(
      { target_type: "upi_id", target_value: "test-scam@ybl", scam_type: "refund_scan", flags: [], channel: "other", consent: true },
      null,
      2,
    ),
  );
  const [etag, setEtag] = useState<string | undefined>();

  useEffect(() => {
    raw.health().then(setHealth);
    raw.samples().then((r) => r.data && setSamples(r.data));
  }, []);

  async function refreshHealth() {
    setHealth(await raw.health());
  }

  function push(label: string, rec: CallRecord, expected?: Sample["expected"]) {
    const id = ++seq;
    const at = new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour12: false });
    setEntries((es) => [{ id, label, at, rec }, ...es].slice(0, 60));
    if (expected) setExpectedFor((m) => ({ ...m, [id]: expected }));
    setSel(id);
    if (isCheck(rec.data) && rec.data.targets.length) {
      const t = rec.data.targets[0];
      setReportBody(
        JSON.stringify(
          {
            target_type: t.type,
            target_value: t.value,
            scam_type: rec.data.scam_type.id === "none" ? "impersonation" : rec.data.scam_type.id,
            flags: rec.data.flags.map((f) => f.id),
            channel: "other",
            consent: true,
          },
          null,
          2,
        ),
      );
    }
    return id;
  }

  async function run(label: string, fn: () => Promise<CallRecord>, expected?: Sample["expected"]) {
    setBusy(true);
    try {
      const rec = await fn();
      return push(label, rec, expected);
    } finally {
      setBusy(false);
    }
  }

  function jsonBody(): CheckBody | null {
    if (tab === "text")
      return {
        kind: "text",
        text,
        ...(sender ? { sender } : {}),
        ...(channel ? { channel: channel as "sms" } : {}),
      };
    if (tab === "upi")
      return {
        kind: "upi",
        upi_id: upiId,
        ...(amount !== "" ? { amount: Number(amount) } : {}),
        ...(note ? { note } : {}),
        request_type: reqType,
      };
    if (tab === "qr_text") return { kind: "qr_text", qr_text: qrText, ...(ctx ? { context_text: ctx } : {}) };
    return null;
  }

  function loadSample(s: Sample) {
    const p = s.payload as Record<string, string | number>;
    if (s.kind === "text") {
      setTab("text");
      setText(String(p.text ?? ""));
      setSender(String(p.sender ?? ""));
      setChannel(String(p.channel ?? ""));
    } else if (s.kind === "upi") {
      setTab("upi");
      setUpiId(String(p.upi_id ?? ""));
      setAmount(p.amount != null ? String(p.amount) : "");
      setNote(String(p.note ?? ""));
      setReqType((p.request_type as "pay") ?? "pay");
    } else {
      setTab("image");
      setImgKind(s.kind === "screenshot" ? "screenshot" : "qr");
      setImgCtx(String(p.context_text ?? ""));
    }
  }

  async function runAll() {
    const rows: { s: Sample; rec: CallRecord<CheckResult> | null; entry?: number }[] = samples.map((s) => ({ s, rec: null }));
    setGrid([...rows]);
    setBusy(true);
    for (let i = 0; i < rows.length; i++) {
      let rec: CallRecord<CheckResult>;
      try {
        rec = await runSample(rows[i].s);
      } catch (err) {
        rec = { method: "GET", url: rows[i].s.image_url ?? "", requestBody: null, status: 0, ok: false, data: null, detail: String(err), roundTripMs: 0, headers: {} };
      }
      rows[i] = { ...rows[i], rec, entry: push(`sample ${rows[i].s.id}`, rec, rows[i].s.expected) };
      setGrid([...rows]);
    }
    setBusy(false);
  }

  const current = entries.find((e) => e.id === sel) ?? null;
  const h = health?.data;
  const passCount = grid?.filter((g) => isCheck(g.rec?.data) && g.rec!.data!.verdict === g.s.expected.verdict && (!g.s.expected.scam_type || g.rec!.data!.scam_type.id === g.s.expected.scam_type)).length ?? 0;

  return (
    <div className="mx-auto max-w-[1500px] space-y-3 p-3">
      {/* Environment */}
      <Win title="Lab · backend test bench — environment">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[280px] flex-1">
            <label className="lbl">API base URL</label>
            <div className="flex gap-1">
              <input className="field mono" value={base} onChange={(e) => setBase(e.target.value)} />
              <button
                className="btn"
                onClick={() => {
                  setApiBase(base);
                  refreshHealth();
                  raw.samples().then((r) => setSamples(r.data ?? []));
                }}
              >
                Use
              </button>
              <button
                className="btn"
                onClick={() => {
                  setApiBase(null);
                  setBase(DEFAULT_API);
                  refreshHealth();
                }}
              >
                Default
              </button>
            </div>
          </div>
          <div>
            <label className="lbl">/health</label>
            <div className="flex items-center gap-2">
              <span
                className="status-led"
                style={{ background: !health ? "#bbb" : h && h.db === "ok" ? "#2ecc40" : h ? "#ffb000" : "#e0201b" }}
              />
              <span className="mono">
                {!health
                  ? "…"
                  : h
                    ? `${h.status} · db ${h.db} · mock_ai ${h.mock_ai} · pack ${h.pack_version} · ${health.roundTripMs.toFixed(0)} ms`
                    : `down: ${health.detail}`}
              </span>
              <button className="btn" onClick={refreshHealth}>
                Ping
              </button>
            </div>
          </div>
          <div>
            <label className="lbl">X-Device-Id (fake a new phone)</label>
            <div className="flex items-center gap-1">
              <span className="sunken mono px-1 py-0.5">{dev || "…"}</span>
              <button className="btn" onClick={() => setDev(resetDeviceId())}>
                New device
              </button>
            </div>
          </div>
          <button
            className="btn"
            disabled={busy}
            onClick={() => {
              if (confirm("POST /demo/reset — delete all reports, targets and check events, then reload the seed?"))
                run("POST /demo/reset", raw.demoReset);
            }}
          >
            Demo reset…
          </button>
        </div>
      </Win>

      <div className="grid gap-3 lg:grid-cols-[440px_minmax(0,1fr)]">
        <div className="space-y-3">
          {/* Inputs */}
          <Win title="Request">
            <div className="tabs" role="tablist">
              {(
                [
                  ["text", "Text"],
                  ["upi", "UPI ID"],
                  ["qr_text", "QR text"],
                  ["image", "Image"],
                  ["report", "Report"],
                  ["other", "Other"],
                ] as [Tab, string][]
              ).map(([k, l]) => (
                <button key={k} role="tab" aria-selected={tab === k} className="tab" onClick={() => setTab(k)}>
                  {l}
                </button>
              ))}
            </div>
            <div className="win p-2" style={{ boxShadow: "none" }}>
              {tab === "text" && (
                <>
                  <label className="lbl">text (1–5,000)</label>
                  <textarea className="field" rows={6} value={text} onChange={(e) => setText(e.target.value)} />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="lbl">sender</label>
                      <input className="field" value={sender} onChange={(e) => setSender(e.target.value)} placeholder="VM-SBIINB" />
                    </div>
                    <div>
                      <label className="lbl">channel</label>
                      <select className="field" value={channel} onChange={(e) => setChannel(e.target.value)}>
                        <option value="">(none)</option>
                        {["sms", "whatsapp", "call", "qr", "collect", "other"].map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}
              {tab === "upi" && (
                <>
                  <label className="lbl">upi_id</label>
                  <input className="field mono" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="sbi-kyc-update@ybl" />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="lbl">amount</label>
                      <input className="field" type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
                    </div>
                    <div>
                      <label className="lbl">request_type</label>
                      <select className="field" value={reqType} onChange={(e) => setReqType(e.target.value as "pay")}>
                        <option>pay</option>
                        <option>collect</option>
                      </select>
                    </div>
                  </div>
                  <label className="lbl">note (≤ 200)</label>
                  <input className="field" value={note} onChange={(e) => setNote(e.target.value)} />
                </>
              )}
              {tab === "qr_text" && (
                <>
                  <label className="lbl">qr_text</label>
                  <textarea className="field mono" rows={3} value={qrText} onChange={(e) => setQrText(e.target.value)} placeholder="upi://pay?pa=…" />
                  <label className="lbl">context_text</label>
                  <textarea className="field" rows={3} value={ctx} onChange={(e) => setCtx(e.target.value)} />
                </>
              )}
              {tab === "image" && (
                <>
                  <label className="lbl">file (PNG/JPEG/WebP ≤ 5 MB)</label>
                  <input ref={fileRef} type="file" accept="image/*" className="field" />
                  <label className="lbl">kind</label>
                  <select className="field" value={imgKind} onChange={(e) => setImgKind(e.target.value as "qr")}>
                    <option>qr</option>
                    <option>screenshot</option>
                  </select>
                  <label className="lbl">context_text</label>
                  <textarea className="field" rows={2} value={imgCtx} onChange={(e) => setImgCtx(e.target.value)} />
                  <label className="lbl">sender</label>
                  <input className="field" value={imgSender} onChange={(e) => setImgSender(e.target.value)} />
                  <p className="mt-1">Sample images:</p>
                  <div className="flex flex-wrap gap-1">
                    {["refund-qr", "merchant-qr", "no-qr", "kyc-screenshot"].map((n) => (
                      <button
                        key={n}
                        className="btn"
                        disabled={busy}
                        onClick={async () => {
                          const res = await fetch(`${apiBase()}/samples/${n}.png`);
                          const blob = await res.blob();
                          const kind = n === "kyc-screenshot" ? "screenshot" : "qr";
                          run(`image ${n}.png (${kind})`, () =>
                            raw.checkImage({ file: blob, kind, filename: `${n}.png`, context_text: imgCtx || undefined, sender: imgSender || undefined }),
                          );
                        }}
                      >
                        {n}.png
                      </button>
                    ))}
                  </div>
                </>
              )}
              {tab === "report" && (
                <>
                  <label className="lbl">POST /reports body (pre-filled from the last check&apos;s first target)</label>
                  <textarea className="field mono" rows={10} value={reportBody} onChange={(e) => setReportBody(e.target.value)} />
                  <div className="mt-2 flex flex-wrap gap-1">
                    <button
                      className="btn primary"
                      disabled={busy}
                      onClick={() => {
                        let b;
                        try {
                          b = JSON.parse(reportBody);
                        } catch {
                          alert("Body is not valid JSON");
                          return;
                        }
                        run("POST /reports", () => raw.report(b));
                      }}
                    >
                      POST /reports
                    </button>
                    <button className="btn" disabled={busy} onClick={() => run("DELETE /me", raw.deleteMe)}>
                      DELETE /me
                    </button>
                  </div>
                </>
              )}
              {tab === "other" && (
                <div className="flex flex-wrap gap-1">
                  <button className="btn" disabled={busy} onClick={() => run("GET /dashboard", raw.dashboard)}>
                    GET /dashboard
                  </button>
                  <button className="btn" disabled={busy} onClick={() => run("GET /samples", raw.samples)}>
                    GET /samples
                  </button>
                  <button className="btn" disabled={busy} onClick={() => run("GET /health", raw.health)}>
                    GET /health
                  </button>
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={async () => {
                      const id = await run(`GET /pack${etag ? " (If-None-Match)" : ""}`, () => raw.pack(etag));
                      void id;
                    }}
                  >
                    GET /pack {etag ? "(304 test)" : ""}
                  </button>
                  <button
                    className="btn"
                    disabled={!current?.rec.headers["etag"]}
                    onClick={() => setEtag(current?.rec.headers["etag"])}
                    title="Use the ETag of the selected response for the next /pack call"
                  >
                    Use selected ETag
                  </button>
                </div>
              )}

              {(tab === "text" || tab === "upi" || tab === "qr_text" || tab === "image") && (
                <div className="mt-3 flex gap-1">
                  <button
                    className="btn primary"
                    disabled={busy}
                    onClick={() => {
                      if (tab === "image") {
                        const f = fileRef.current?.files?.[0];
                        if (!f) return alert("Choose a file first");
                        run(`POST /check/image (${imgKind})`, () =>
                          raw.checkImage({ file: f, filename: f.name, kind: imgKind, context_text: imgCtx || undefined, sender: imgSender || undefined }),
                        );
                      } else {
                        const b = jsonBody()!;
                        run(`POST /check (${b.kind})`, () => raw.check(b));
                      }
                    }}
                  >
                    {busy ? "Working…" : "POST /check"}
                  </button>
                  {tab !== "image" && (
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() => {
                        const b = jsonBody()!;
                        run(`POST /explain (${b.kind})`, () => raw.explain(b));
                      }}
                    >
                      POST /explain (AI)
                    </button>
                  )}
                </div>
              )}
            </div>
          </Win>

          {/* Samples */}
          <Win title={`Samples (${samples.length}) · run all`}>
            <div className="mb-2 flex items-center gap-2">
              <button className="btn primary" disabled={busy || !samples.length} onClick={runAll}>
                Run all samples
              </button>
              {grid && (
                <span>
                  <b>
                    {passCount}/{grid.length}
                  </b>{" "}
                  pass
                </span>
              )}
            </div>
            <table className="grid">
              <thead>
                <tr>
                  <th>sample</th>
                  <th>expected</th>
                  <th>got</th>
                  <th>ms</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {samples.map((s) => {
                  const row = grid?.find((g) => g.s.id === s.id);
                  const d = isCheck(row?.rec?.data) ? row!.rec!.data! : null;
                  const ok = d ? d.verdict === s.expected.verdict && (!s.expected.scam_type || d.scam_type.id === s.expected.scam_type) : null;
                  return (
                    <tr key={s.id} className={ok === null ? "" : ok ? "pass" : "fail"}>
                      <td>
                        <button className="underline" onClick={() => (row?.entry ? setSel(row.entry) : loadSample(s))} title={s.description}>
                          {s.id}
                        </button>
                      </td>
                      <td className="mono">
                        {s.expected.verdict}
                        {s.expected.scam_type ? ` / ${s.expected.scam_type}` : ""}
                      </td>
                      <td className="mono">{d ? `${d.verdict} / ${d.scam_type.id} (${d.score})` : row?.rec ? `ERR ${row.rec.status}` : "—"}</td>
                      <td className="mono">{row?.rec ? row.rec.roundTripMs.toFixed(0) : ""}</td>
                      <td>
                        <button className="btn" onClick={() => loadSample(s)}>
                          Load
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Win>

          {/* History */}
          <Win title={`History (${entries.length})`}>
            <div className="sunken max-h-[260px] overflow-auto">
              {entries.map((e) => {
                const d = e.rec.data;
                return (
                  <button
                    key={e.id}
                    onClick={() => setSel(e.id)}
                    className="mono flex w-full gap-2 px-1 text-left"
                    style={{ background: e.id === sel ? "#0a246a" : undefined, color: e.id === sel ? "#fff" : undefined }}
                  >
                    <span>{e.at}</span>
                    <span className="flex-1 truncate">{e.label}</span>
                    <span>{e.rec.status || "ERR"}</span>
                    <span>{isCheck(d) ? `${d.score} ${d.verdict}` : ""}</span>
                  </button>
                );
              })}
              {!entries.length && <p className="p-1 italic">No calls yet.</p>}
            </div>
          </Win>
        </div>

        <Win title={current ? `Response · ${current.label}` : "Response"} className="min-w-0">
          {current ? <Output e={current} expected={expectedFor[current.id]} /> : <p>Run a request to see everything the API returned.</p>}
        </Win>
      </div>
    </div>
  );
}
