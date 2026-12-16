"use client";

import {
  Camera,
  ImagePlus,
  Link2,
  Loader2,
  MessageSquareText,
  Mic,
  QrCode,
  RotateCcw,
  ScanText,
  Square,
  X,
} from "lucide-react";
import { startTransition, useEffect, useRef, useState, ViewTransition } from "react";
import { FeedbackDialog, type FeedbackContext } from "@/components/feedback-dialog";
import { InstallHint } from "@/components/install-hint";
import { ReportDialog } from "@/components/report-dialog";
import type { ReportPrefill } from "@/components/report-form";
import { type ExplainSource, ReadAloudSwitch, ResultCard, spokenResult, VERDICT_STYLE } from "@/components/result-card";
import { Input } from "@/components/ui/input";
import { usePreScore, useServerState, WakeBanner } from "@/components/wake-status";
import type { Channel, CheckBody, CheckResult, InputKind, Sample, Verdict } from "@/lib/api";
import { ApiError, api, fetchSampleImage } from "@/lib/api";
import { detectInput } from "@/lib/detect";
import { useLang, useReadAloud, useT } from "@/lib/prefs";
import type { StringKey } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { type DictationError, speakBi, stopSpeaking, useDictation, useTtsSupported } from "@/lib/voice";

type Photo = { id: number; file: Blob; name: string; kind: "qr" | "screenshot" | null; url: string };
/** One checked item. Items checked together share a batch id. */
type Done = {
  id: string;
  batch: number;
  summary: string;
  r: CheckResult;
  channel: Channel;
  inputKind: InputKind;
  /** The typed request (for the AI second opinion). Photos: built from what we read, see explainSource. */
  body: CheckBody | null;
  sender?: string;
  context?: string;
};
type Call = Omit<Done, "id" | "batch" | "r"> & { run: () => Promise<CheckResult> };

/** Something shared into the app (Android share sheet or the browser extension). */
export type SharedInput = { text?: string; files?: { file: Blob; name: string }[]; autoRun?: boolean; notice?: string };

const MIC_ERROR: Record<DictationError, StringKey> = {
  "not-allowed": "mic_denied",
  "no-speech": "mic_no_speech",
  network: "mic_network",
  other: "mic_error",
};

/** What the AI second opinion should re-read for a result: the typed input, or the text we read from a photo. */
function explainSource(d: Done): ExplainSource {
  if (d.body) return d.body;
  if (d.inputKind === "screenshot" && d.r.extracted.ocr_text?.trim()) {
    return { kind: "text", text: d.r.extracted.ocr_text.slice(0, 5000), ...(d.sender ? { sender: d.sender } : {}) };
  }
  if (d.inputKind === "qr_image" && d.r.extracted.qr_text) {
    return { kind: "qr_text", qr_text: d.r.extracted.qr_text, ...(d.context ? { context_text: d.context } : {}) };
  }
  return null;
}

const CHANNELS: Channel[] = ["sms", "whatsapp", "call", "other"];
const MAX_PHOTOS = 6;
const VERDICT_RANK: Record<Verdict, number> = { scam: 3, suspicious: 2, not_sure: 1, low_risk: 0 };

let photoSeq = 0;
let batchSeq = 0;

/** Riskiest first: verdict, then score. */
function byRisk(a: Done, b: Done) {
  return VERDICT_RANK[b.r.verdict] - VERDICT_RANK[a.r.verdict] || b.r.score - a.r.score;
}

export function CheckApp({ initial }: { initial?: SharedInput } = {}) {
  const t = useT();
  const lang = useLang();
  const server = useServerState();
  const readAloud = useReadAloud();
  const ttsSupported = useTtsSupported();

  const [text, setText] = useState(() => initial?.text?.slice(0, 5000) ?? "");
  const [sender, setSender] = useState("");
  const [channel, setChannel] = useState<Channel | "">("");
  const [showDetails, setShowDetails] = useState(false);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [collect, setCollect] = useState(false);
  // Shared screenshots arrive already chosen: a screenshot check also reads any QR in the picture.
  const [photos, setPhotos] = useState<Photo[]>(() =>
    (initial?.files ?? []).slice(0, MAX_PHOTOS).map((f) => ({
      id: ++photoSeq,
      file: f.file,
      name: f.name,
      kind: "screenshot" as const,
      url: URL.createObjectURL(f.file),
    })),
  );
  const [samples, setSamples] = useState<Sample[]>([]);
  const [dragging, setDragging] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"input" | "result">("input");
  const [history, setHistory] = useState<Done[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [batchErrors, setBatchErrors] = useState<Record<number, string[]>>({});
  const [reportOpen, setReportOpen] = useState(false);
  const [wrongCtx, setWrongCtx] = useState<FeedbackContext | null>(null);
  const [aiScores, setAiScores] = useState<Record<string, number>>({});
  const [notice, setNotice] = useState<string | null>(initial?.notice ?? null);
  // Shared from another app: check it as soon as the server is awake.
  const autoRun = useRef(!!initial?.autoRun && !!(initial.text?.trim() || initial.files?.length));

  const mic = useDictation(lang, (said) => {
    if (said) setText((cur) => (cur.trim() ? `${cur.trimEnd()} ${said}` : said));
  });

  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const urlsRef = useRef<string[]>([]);

  const detected = detectInput(text);
  const preScore = usePreScore(text); // null until the pre-score is designed
  const current = history.find((h) => h.id === currentId) ?? null;
  const batch = current ? history.filter((h) => h.batch === current.batch).sort(byRisk) : [];
  const hasQrPhoto = photos.some((p) => p.kind === "qr");

  useEffect(() => {
    // CSS fallback for browsers without the View Transitions API.
    if (typeof document.startViewTransition !== "function") document.documentElement.classList.add("no-vt");
    urlsRef.current.push(...photos.map((p) => p.url)); // shared photos made in the initial state
    const urls = urlsRef.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (server === "ready") api.samples().then(setSamples).catch(() => {});
  }, [server]);

  useEffect(() => {
    if (autoRun.current && server === "ready" && (text.trim() || photos.length)) {
      autoRun.current = false;
      submit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server, text, photos]);

  function addPhotos(files: { file: Blob; name: string; kind?: Photo["kind"] }[]) {
    if (!files.length) return;
    setError(null);
    setPhotos((cur) => {
      const room = MAX_PHOTOS - cur.length;
      if (files.length > room) setError(t("too_many_photos", { n: MAX_PHOTOS }));
      const add = files.slice(0, Math.max(0, room)).map((f) => {
        const url = URL.createObjectURL(f.file);
        urlsRef.current.push(url);
        return { id: ++photoSeq, file: f.file, name: f.name, kind: f.kind ?? null, url };
      });
      return [...cur, ...add];
    });
  }

  function addFileList(list: FileList | File[] | null | undefined) {
    const files = Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
    addPhotos(files.map((f) => ({ file: f, name: f.name || "pasted.png" })));
  }

  function removePhoto(id: number) {
    setPhotos((cur) => cur.filter((p) => p.id !== id));
  }

  function setPhotoKind(id: number, kind: Photo["kind"]) {
    setPhotos((cur) => cur.map((p) => (p.id === id ? { ...p, kind } : p)));
  }

  function shortText(s: string) {
    s = s.trim();
    return s.length > 160 ? s.slice(0, 157) + "…" : s;
  }

  /** Build one call per thing the user gave us: the typed text (if any) and every photo. */
  function buildCalls(): Call[] | null {
    const calls: Call[] = [];
    const ch = (channel || "other") as Channel;
    const typed = text.trim();
    // With a QR photo, the typed text is the message that came with it (the QR debit-vs-credit check).
    const qrContext = hasQrPhoto && detected.kind === "text" ? typed : "";

    if (detected.kind === "upi") {
      const body: CheckBody = {
        kind: "upi",
        upi_id: detected.upi_id,
        request_type: collect ? "collect" : "pay",
        ...(amount !== "" ? { amount: Number(amount) } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      calls.push({ summary: shortText(typed), channel: collect ? "collect" : ch, inputKind: "upi", body, run: () => api.check(body) });
    } else if (detected.kind === "qr_text") {
      const body: CheckBody = { kind: "qr_text", qr_text: detected.qr_text, ...(detected.context_text ? { context_text: detected.context_text } : {}) };
      calls.push({ summary: shortText(typed), channel: "qr", inputKind: "qr_text", body, run: () => api.check(body) });
    } else if (detected.kind === "text") {
      const body: CheckBody = {
        kind: "text",
        text: detected.text,
        ...(sender.trim() ? { sender: sender.trim() } : {}),
        ...(channel ? { channel } : {}),
      };
      calls.push({ summary: `${t("text_item")}: ${shortText(typed)}`, channel: ch, inputKind: "text", body, run: () => api.check(body) });
    }

    photos.forEach((p, i) => {
      const kind = p.kind!;
      const label = `📷 ${t("photo_n_of", { i: i + 1 })} · ${kind === "qr" ? t("photo_qr") : t("photo_screenshot")}`;
      calls.push({
        summary: kind === "qr" && qrContext ? `${label} · “${shortText(qrContext).slice(0, 60)}”` : label,
        channel: kind === "qr" ? "qr" : ch,
        inputKind: kind === "qr" ? "qr_image" : "screenshot",
        body: null,
        sender: kind === "screenshot" ? sender.trim() || undefined : undefined,
        context: kind === "qr" ? qrContext || undefined : undefined,
        run: () =>
          api.checkImage({
            file: p.file,
            filename: p.name,
            kind,
            context_text: kind === "qr" ? qrContext || undefined : undefined,
            sender: kind === "screenshot" ? sender.trim() || undefined : undefined,
          }),
      });
    });
    return calls;
  }

  async function submit() {
    setError(null);
    setNotice(null);
    if (mic.listening) mic.stop();
    if (photos.some((p) => !p.kind)) {
      setError(t("photo_what"));
      return;
    }
    const calls = buildCalls();
    if (!calls || !calls.length) {
      setError(t("empty_input"));
      return;
    }

    setBusy(true);
    try {
      const results = await Promise.allSettled(calls.map((c) => c.run()));
      const b = ++batchSeq;
      const done: Done[] = [];
      const failed: string[] = [];
      results.forEach((res, i) => {
        if (res.status === "fulfilled") {
          const { run: _run, ...c } = calls[i];
          void _run;
          done.push({ ...c, id: res.value.check_id, batch: b, r: res.value });
        }
        else failed.push(`${calls[i].summary}: ${res.reason instanceof ApiError ? res.reason.detail : t("error_generic")}`);
      });
      if (!done.length) {
        setError(failed.join(" · "));
        return;
      }
      done.sort(byRisk);
      // A transition, so React's <ViewTransition> morphs the input into the result.
      startTransition(() => {
        setHistory((h) => [...done, ...h].slice(0, 30));
        setBatchErrors((m) => ({ ...m, [b]: failed }));
        setCurrentId(done[0].id);
        setView("result");
      });
      window.scrollTo({ top: 0 });
      // For people who can't read the screen: say the answer out loud.
      if (readAloud && ttsSupported) speakBi(done[0].id, spokenResult(done[0].r), lang);
    } finally {
      setBusy(false);
    }
  }

  function backToInput(opts: { clear?: boolean; keepPhotos?: boolean; fill?: string; pickFile?: boolean } = {}) {
    stopSpeaking();
    startTransition(() => {
      setView("input");
      if (opts.clear) {
        setText("");
        setSender("");
        setChannel("");
        setAmount("");
        setNote("");
        setCollect(false);
        setShowDetails(false);
      }
      if (!opts.keepPhotos) setPhotos([]);
      if (opts.fill !== undefined) setText(opts.fill);
    });
    setTimeout(() => (opts.pickFile ? fileRef.current?.click() : textRef.current?.focus()), 80);
  }

  async function loadSample(s: Sample) {
    setError(null);
    const p = s.payload as Record<string, string | number | undefined>;
    setPhotos([]);
    setSender(String(p.sender ?? ""));
    setChannel((p.channel as Channel) ?? "");
    setShowDetails(!!p.sender);
    if (s.kind === "text") setText(String(p.text ?? ""));
    else if (s.kind === "upi") {
      setText(String(p.upi_id ?? ""));
      setAmount(p.amount != null ? String(p.amount) : "");
      setNote(String(p.note ?? ""));
      setCollect(p.request_type === "collect");
    } else if (s.image_url) {
      setText(String(p.context_text ?? ""));
      try {
        const blob = await fetchSampleImage(s.image_url);
        addPhotos([{ file: blob, name: s.image_url.split("/").pop() || "sample.png", kind: s.kind === "screenshot" ? "screenshot" : "qr" }]);
      } catch (e) {
        setError(e instanceof ApiError ? e.detail : t("error_generic"));
      }
    }
  }

  const reportPrefill: ReportPrefill | null = current
    ? {
        targets: current.r.targets.map((x) => ({ type: x.type, value: x.value })),
        scam_type: current.r.scam_type.id,
        flags: current.r.flags.map((f) => f.id),
        channel: current.channel,
      }
    : null;

  const hint =
    detected.kind === "upi"
      ? { icon: QrCode, key: "detected_upi" as StringKey }
      : detected.kind === "qr_text"
        ? { icon: Link2, key: "detected_qr" as StringKey }
        : detected.kind === "text"
          ? { icon: MessageSquareText, key: "detected_text" as StringKey }
          : null;

  // ---------------------------------------------------------------- result view
  if (view === "result" && current) {
    const failed = batchErrors[current.batch] ?? [];
    return (
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-2 sm:px-8">
        <ViewTransition name="probe" share="morph" default="none">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 basis-64 text-[0.95rem] text-muted-foreground">
              {t("you_checked")}: <span className="font-semibold text-foreground [overflow-wrap:anywhere]">{current.summary}</span>
            </p>
            <button
              type="button"
              className="press flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-[0.95rem] font-semibold text-primary-foreground hover:bg-primary-hover"
              onClick={() => backToInput({ clear: true })}
            >
              <RotateCcw className="size-4" aria-hidden /> {t("check_another")}
            </button>
          </div>
        </ViewTransition>

        {batch.length > 1 && (
          <div className="mb-5 space-y-2">
            <p className="text-[0.95rem] font-medium">{t("batch_title", { n: batch.length })}</p>
            <div className="flex flex-wrap gap-2" role="tablist">
              {batch.map((h) => {
                const V = VERDICT_STYLE[h.r.verdict];
                const active = h.id === current.id;
                return (
                  <button
                    key={h.id}
                    role="tab"
                    aria-selected={active}
                    onClick={() => startTransition(() => setCurrentId(h.id))}
                    className={cn(
                      "press flex min-w-0 max-w-full items-center gap-2 rounded-full border-2 py-1.5 pl-1.5 pr-4 text-left text-[0.95rem] font-medium sm:max-w-xs",
                      active ? "border-foreground bg-card" : "border-transparent bg-card/70 hover:bg-card",
                    )}
                  >
                    <span className={cn("font-display grid size-8 shrink-0 place-items-center rounded-full text-sm font-extrabold tabular-nums", V.field)}>
                      {h.r.verdict === "not_sure" ? "?" : h.r.score}
                    </span>
                    <span className="truncate">{h.summary}</span>
                  </button>
                );
              })}
            </div>
            {failed.length > 0 && (
              <p className="text-sm text-v-scam-fg">{t("batch_failed", { n: failed.length, d: failed.join(" · ") })}</p>
            )}
          </div>
        )}

        <ViewTransition key={current.id} enter="result-enter" default="none">
          <div className="vt-fallback">
            <ResultCard
              r={current.r}
              explainBody={explainSource(current)}
              onExplained={(score) => setAiScores((m) => ({ ...m, [current.id]: score }))}
              actions={{
                onReport: () => setReportOpen(true),
                onWrong: () => setWrongCtx({ r: current.r, inputKind: current.inputKind, aiScore: aiScores[current.id] ?? null }),
                onAnother: () => backToInput({ clear: true }),
                onRetake: current.r.flags.some((f) => f.id === "qr_unreadable" || f.id === "ocr_failed")
                  ? () => backToInput({ pickFile: true })
                  : undefined,
                onPasteInstead:
                  current.r.verdict === "not_sure" ? () => backToInput({ fill: current.r.extracted.ocr_text ?? text }) : undefined,
              }}
            />
          </div>
        </ViewTransition>

        {history.some((h) => h.batch !== current.batch) && (
          <section className="mt-12">
            <h2 className="font-display mb-3 text-[1.35rem] font-extrabold tracking-[-0.02em]">{t("earlier_checks")}</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {history
                .filter((h) => h.batch !== current.batch)
                .map((h) => {
                  const V = VERDICT_STYLE[h.r.verdict];
                  return (
                    <li key={h.id}>
                      <button
                        className={cn("press flex w-full items-center gap-3 rounded-2xl p-3 text-left", V.field)}
                        onClick={() => {
                          stopSpeaking();
                          startTransition(() => setCurrentId(h.id));
                        }}
                      >
                        <span className={cn("text-lg font-bold tabular-nums", V.text)}>{h.r.verdict === "not_sure" ? "?" : h.r.score}</span>
                        <span className="min-w-0 flex-1 truncate">{h.summary}</span>
                        <span className={cn("text-sm font-semibold", V.text)}>{t(`verdict_${h.r.verdict}` as StringKey)}</span>
                      </button>
                    </li>
                  );
                })}
            </ul>
          </section>
        )}

        <ReportDialog open={reportOpen} onOpenChange={setReportOpen} prefill={reportPrefill} />
        <FeedbackDialog ctx={wrongCtx} onOpenChange={(o) => !o && setWrongCtx(null)} />
      </div>
    );
  }

  // ---------------------------------------------------------------- hero / input view
  const showSenderFields = showDetails && detected.kind !== "upi" && detected.kind !== "qr_text";
  const tool = "press flex h-11 items-center gap-2 rounded-full px-3.5 text-[0.95rem] font-medium hover:bg-secondary disabled:opacity-50";

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-8">
      <section className="pb-7 pt-6 text-center sm:pb-10 sm:pt-12">
        <h1
          className={cn(
            "font-display m-rise mx-auto max-w-[15ch] text-[2.6rem] font-extrabold tracking-[-0.022em] sm:text-[4.2rem] lg:text-[5.4rem]",
            lang === "hi" ? "leading-[1.2]" : "leading-[0.95]",
          )}
        >
          {t("hero_title")}
        </h1>
        <p className="m-rise mx-auto mt-4 max-w-[48ch] text-[1.1rem] leading-relaxed text-muted-foreground" style={{ animationDelay: "80ms" }}>
          {t("hero_sub")}
        </p>
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <WakeBanner state={server} />
          {notice && (
            <p className="rounded-2xl bg-v-warn-bg px-4 py-3 text-[0.95rem] text-v-warn-fg" role="status">
              {notice}
            </p>
          )}

          <ViewTransition name="probe" share="morph" default="none">
            <form
              className={cn(
                "m-rise rounded-[1.75rem] bg-card p-3 shadow-[0_2px_0_var(--border),0_24px_60px_-32px_rgba(19,34,58,0.45)] dark:shadow-[0_2px_0_var(--border)]",
                dragging && "ring-4 ring-brand",
              )}
              style={{ animationDelay: "160ms" }}
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("Files")) {
                  e.preventDefault();
                  setDragging(true);
                }
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                addFileList(e.dataTransfer.files);
              }}
            >
              <textarea
                ref={textRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onPaste={(e) => {
                  const imgs = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
                  if (imgs.length) {
                    e.preventDefault();
                    addFileList(imgs);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
                }}
                placeholder={hasQrPhoto ? t("photo_context") : t("input_placeholder")}
                aria-label={t("input_placeholder")}
                rows={photos.length ? 3 : 4}
                maxLength={5000}
                className="block w-full resize-none rounded-[1.25rem] bg-well p-4 text-[1.15rem] leading-relaxed outline-none focus-visible:outline-none focus:ring-2 focus:ring-foreground/35"
              />

              <div className="space-y-3 px-2 pt-3 empty:hidden">
                {mic.listening && (
                  <p className="flex items-start gap-2 text-[0.95rem] text-v-scam-fg" role="status" aria-live="polite">
                    <span className="mt-1.5 size-2.5 shrink-0 animate-pulse rounded-full bg-v-scam-arc" aria-hidden />
                    <span>
                      {t("mic_listening")}
                      {mic.interim && <span className="block text-foreground italic">{mic.interim}</span>}
                    </span>
                  </p>
                )}
                {mic.error && !mic.listening && (
                  <p className="text-sm text-v-scam-fg" role="alert">
                    {t(MIC_ERROR[mic.error])}
                  </p>
                )}
                {hint && !mic.listening && (
                  <p className="m-fade flex w-fit items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-sm font-semibold text-accent-foreground">
                    <hint.icon className="size-4" aria-hidden /> {t(hint.key)}
                    {preScore && (
                      <span className="ml-1 rounded-full bg-card px-1.5 text-xs">
                        {t("prescore_label")} · {preScore.score}
                      </span>
                    )}
                  </p>
                )}

                {detected.kind === "upi" && (
                  <div className="m-fade grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1 text-sm font-medium">
                      <span>{t("upi_amount")}</span>
                      <Input type="number" min={0} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-11 text-base" />
                    </label>
                    <label className="space-y-1 text-sm font-medium">
                      <span>{t("upi_note")}</span>
                      <Input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} className="h-11 text-base" />
                    </label>
                    <label className="flex items-start gap-2.5 text-[0.95rem] sm:col-span-2">
                      <input type="checkbox" checked={collect} onChange={(e) => setCollect(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
                      {t("upi_collect")}
                    </label>
                  </div>
                )}

                {photos.length > 0 && (
                  <div className="space-y-2">
                    {photos.length > 1 && <p className="text-sm font-medium">{t("photos_n", { n: photos.length })}</p>}
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {photos.map((p, i) => (
                        <li key={p.id} className="m-pop flex gap-3 rounded-2xl bg-well p-2.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt={t("photo_n_of", { i: i + 1 })} className="size-20 shrink-0 rounded-xl bg-card object-contain" />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-semibold">
                                {t("photo_n_of", { i: i + 1 })} · <span className="font-normal text-muted-foreground">{t("photo_what")}</span>
                              </p>
                              <button
                                type="button"
                                aria-label={t("photo_remove")}
                                onClick={() => removePhoto(p.id)}
                                className="press grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-card hover:text-foreground"
                              >
                                <X className="size-4" />
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("photo_what")}>
                              {(["qr", "screenshot"] as const).map((k) => (
                                <button
                                  key={k}
                                  type="button"
                                  role="radio"
                                  aria-checked={p.kind === k}
                                  onClick={() => setPhotoKind(p.id, k)}
                                  className={cn(
                                    "press flex h-9 items-center gap-1.5 rounded-full border-2 px-3 text-sm font-medium",
                                    p.kind === k ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-foreground",
                                    !p.kind && "border-v-warn-arc",
                                  )}
                                >
                                  {k === "qr" ? <QrCode className="size-4" aria-hidden /> : <ScanText className="size-4" aria-hidden />}
                                  {k === "qr" ? t("photo_qr") : t("photo_screenshot")}
                                </button>
                              ))}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {showSenderFields && (
                  <div className="m-fade grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1 text-sm font-medium">
                      <span>{t("who_sent")}</span>
                      <Input value={sender} maxLength={64} placeholder={t("who_sent_hint")} onChange={(e) => setSender(e.target.value)} className="h-11 text-base" />
                    </label>
                    <fieldset className="space-y-1 text-sm font-medium">
                      <legend className="mb-1">{t("channel")}</legend>
                      <div className="flex flex-wrap gap-1.5">
                        {CHANNELS.map((c) => (
                          <button
                            type="button"
                            key={c}
                            aria-pressed={channel === c}
                            onClick={() => setChannel(channel === c ? "" : c)}
                            className={cn(
                              "press h-9 rounded-full border-2 px-3 text-sm",
                              channel === c ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-foreground",
                            )}
                          >
                            {t(`ch_${c}` as StringKey)}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1 px-1 pt-2">
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(e) => {
                    addFileList(e.target.files);
                    e.target.value = "";
                  }}
                />
                <input
                  ref={camRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(e) => {
                    addFileList(e.target.files);
                    e.target.value = "";
                  }}
                />
                {mic.supported && (
                  <button
                    type="button"
                    aria-pressed={mic.listening}
                    className={cn(tool, mic.listening && "bg-v-scam-bg text-v-scam-fg hover:bg-v-scam-bg")}
                    onClick={() => (mic.listening ? mic.stop() : mic.start())}
                  >
                    {mic.listening ? <Square className="size-4 fill-current" aria-hidden /> : <Mic className="size-5" aria-hidden />}
                    {mic.listening ? t("mic_stop") : t("mic_btn")}
                  </button>
                )}
                <button type="button" className={tool} disabled={photos.length >= MAX_PHOTOS} onClick={() => fileRef.current?.click()}>
                  <ImagePlus className="size-5" aria-hidden /> {photos.length ? t("add_more_photos") : t("add_photo")}
                </button>
                <button type="button" className={cn(tool, "sm:hidden")} onClick={() => camRef.current?.click()}>
                  <Camera className="size-5" aria-hidden /> {t("take_photo")}
                </button>
                {detected.kind !== "upi" && detected.kind !== "qr_text" && (
                  <button
                    type="button"
                    className={cn(tool, "text-muted-foreground underline underline-offset-4")}
                    onClick={() => setShowDetails((s) => !s)}
                    aria-expanded={showDetails}
                  >
                    {t("more_details")}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="press mt-1 flex h-13 w-full items-center justify-center gap-2 rounded-full bg-primary px-8 text-[1.1rem] font-bold text-primary-foreground hover:bg-primary-hover disabled:opacity-70 sm:ml-auto sm:mt-0 sm:w-auto"
                >
                  {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : null}
                  {busy ? t("checking") : t("check_btn")}
                </button>
              </div>
              {busy && photos.some((p) => p.kind === "screenshot") && <p className="px-3 pt-2 text-sm text-muted-foreground">{t("reading_image")}</p>}
            </form>
          </ViewTransition>

          {error && (
            <p className="rounded-2xl bg-v-scam-bg px-4 py-3 text-v-scam-fg" role="alert">
              {error}
            </p>
          )}
          {current && (
            <p>
              <button className="press rounded-full px-1 font-semibold underline underline-offset-4" onClick={() => startTransition(() => setView("result"))}>
                {t("back_to_result")}
              </button>
            </p>
          )}
        </div>

        <div className="m-rise min-w-0 space-y-6" style={{ animationDelay: "240ms" }}>
          {samples.length > 0 && (
            <section>
              <p className="text-[0.95rem] font-semibold">{t("try_example")}</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {samples.map((s) => (
                  <li key={s.id} className="min-w-0 max-w-full">
                    <button
                      type="button"
                      onClick={() => loadSample(s)}
                      title={s.description}
                      className="press max-w-full rounded-full border-2 border-foreground bg-card px-4 py-2 text-left text-[0.95rem] font-medium hover:bg-brand hover:text-brand-ink"
                    >
                      {s.title}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <ReadAloudSwitch className="bg-card" />
          <p className="text-sm text-muted-foreground">{t("privacy_line")}</p>
        </div>
      </div>
      <InstallHint className="mx-auto mt-10 max-w-xl" />
    </div>
  );
}
