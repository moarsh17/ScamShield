"use client";

import {
  AlertOctagon,
  AlertTriangle,
  CircleHelp,
  Flag as FlagIcon,
  Loader2,
  MessageSquareWarning,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Square,
  Users,
  Volume2,
} from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { CheckBody, CheckResult, ExplainResult, Flag, Severity, Verdict } from "@/lib/api";
import { ApiError, api, scoreSteps } from "@/lib/api";
import { type Lang, setReadAloud, translate, useBi, useLang, useReadAloud, useT } from "@/lib/prefs";
import type { StringKey } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { speakBi, stopSpeaking, useHasVoice, useSpeakingId, useTtsSupported } from "@/lib/voice";

// Marigold: the answer is a signboard. One huge verdict word in a soft colour field; everything else calm.
export const VERDICT_STYLE: Record<Verdict, { box: string; text: string; field: string; bar: string; mark: string; icon: typeof AlertOctagon }> = {
  scam: { box: "bg-v-scam-bg border-v-scam-arc/40", text: "text-v-scam-fg", field: "bg-v-scam-bg text-v-scam-fg", bar: "bg-v-scam-arc", mark: "var(--v-scam-mark)", icon: AlertOctagon },
  suspicious: { box: "bg-v-warn-bg border-v-warn-arc/40", text: "text-v-warn-fg", field: "bg-v-warn-bg text-v-warn-fg", bar: "bg-v-warn-arc", mark: "var(--v-warn-mark)", icon: AlertTriangle },
  // not_sure shares the amber of "suspicious": it must never look reassuring.
  not_sure: { box: "bg-v-warn-bg border-v-warn-arc/40", text: "text-v-warn-fg", field: "bg-v-warn-bg text-v-warn-fg", bar: "bg-v-warn-arc", mark: "var(--v-warn-mark)", icon: CircleHelp },
  low_risk: { box: "bg-v-low-bg border-v-low-arc/40", text: "text-v-low-fg", field: "bg-v-low-bg text-v-low-fg", bar: "bg-v-low-arc", mark: "var(--v-low-mark)", icon: ShieldAlert },
};

const SEV_STYLE: Record<Severity, string> = {
  critical: "bg-v-scam-fg text-background",
  high: "bg-v-scam-bg text-v-scam-fg",
  medium: "bg-v-warn-bg text-v-warn-fg",
  low: "bg-secondary text-muted-foreground",
  info: "bg-secondary text-muted-foreground",
};

const SEV_LABEL: Record<Severity, { en: string; hi: string }> = {
  critical: { en: "Critical", hi: "बहुत गंभीर" },
  high: { en: "High", hi: "गंभीर" },
  medium: { en: "Medium", hi: "मध्यम" },
  low: { en: "Low", hi: "हल्का" },
  info: { en: "Info", hi: "जानकारी" },
};

export function SeverityChip({ s }: { s: Severity }) {
  const bi = useBi();
  return (
    <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", SEV_STYLE[s])}>
      {bi(SEV_LABEL[s])}
    </span>
  );
}

function subscribeMotion(cb: () => void) {
  const m = window.matchMedia("(prefers-reduced-motion: reduce)");
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}

function useReducedMotion() {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

/** Counts 0 → `to` once per result (instant with reduced motion). */
function useCountUp(to: number, key: string, ms = 520, delay = 250) {
  const reduce = useReducedMotion();
  const [st, setSt] = useState({ key: "", n: 0 });
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    const t0 = performance.now() + delay;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / ms));
      setSt({ key, n: Math.round(to * (1 - Math.pow(1 - p, 3))) });
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, key, ms, delay, reduce]);
  if (reduce) return to;
  return st.key === key ? st.n : 0;
}

function FlagItem({ f, mark, delay }: { f: Flag; mark: string; delay?: number }) {
  const bi = useBi();
  const t = useT();
  const fromAi = f.id.startsWith("ai_");
  return (
    <li className={cn(delay !== undefined && "m-rise")} style={delay !== undefined ? { animationDelay: `${delay}ms` } : undefined}>
      <div className="mb-1 flex flex-wrap items-center gap-1.5">
        <SeverityChip s={f.severity} />
        {fromAi && <SourceChip ai label={t("source_ai")} />}
      </div>
      <p className="text-[1.1rem] font-medium leading-snug">{bi(f)}</p>
      {f.evidence && (
        <p className="mt-1.5 text-[0.95rem] [overflow-wrap:anywhere]">
          <mark
            className="m-mark rounded bg-transparent px-1 py-0.5 text-foreground [box-decoration-break:clone]"
            style={{ ["--mark" as string]: mark, animationDelay: `${(delay ?? 0) + 120}ms` }}
          >
            {f.evidence}
          </mark>
        </p>
      )}
    </li>
  );
}

function SourceChip({ ai, label }: { ai?: boolean; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        ai ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground",
      )}
    >
      {ai && <Sparkles className="size-3" aria-hidden />}
      {label}
    </span>
  );
}

/** What to send to /explain for this result, or null if there is no text to send. */
export type ExplainSource = CheckBody | null;

/** Explainable scoring: every rule's weight and the running score, then an optional AI second opinion. */
function HowScored({
  r,
  explainBody,
  onExplained,
}: {
  r: CheckResult;
  explainBody?: ExplainSource;
  onExplained?: (scoreAfter: number) => void;
}) {
  const t = useT();
  const bi = useBi();
  const steps = scoreSteps(r.flags);
  const last = steps[steps.length - 1]?.running ?? 0;
  const [open, setOpen] = useState(false);
  const [ai, setAi] = useState<ExplainResult | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiErr, setAiErr] = useState<string | null>(null);

  async function askAi() {
    if (!explainBody) return;
    setAiBusy(true);
    setAiErr(null);
    try {
      const res = await api.explain(explainBody);
      setAi(res);
      if (res.ai_status !== "unavailable") onExplained?.(res.score_after);
    } catch (e) {
      setAiErr(e instanceof ApiError ? e.detail : t("error_generic"));
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <section className="rounded-[1.5rem] bg-card">
      <button
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span className="font-display text-[1.35rem] font-extrabold tracking-[-0.02em]">{t("why_score")}</span>
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-[1.3rem] font-bold leading-none transition-transform duration-200",
            open && "rotate-45",
          )}
          aria-hidden
        >
          +
        </span>
      </button>
      {open && (
        <div className="m-fade grid gap-8 px-5 pb-6 text-[0.95rem] @3xl:grid-cols-2">
          {/* 1. Rules: these alone decide the score shown above */}
          <div className="space-y-3">
            <h4 className="text-[1.05rem] font-bold">{t("rules_part")}</h4>
            <p className="text-muted-foreground">{t("why_intro")}</p>
            {steps.length > 0 && (
              <table className="w-full text-left">
                <thead className="text-sm text-muted-foreground">
                  <tr>
                    <th className="py-1 font-medium">{t("flag_col")}</th>
                    <th className="py-1 text-right font-medium">{t("weight")}</th>
                    <th className="w-16 py-1 text-right font-medium">{t("running")}</th>
                  </tr>
                </thead>
                <tbody>
                  {steps.map((s) => (
                    <tr key={s.flag.id} className="border-t align-top">
                      <td className="py-2 pr-2">
                        <span className="block leading-snug">{bi(s.flag)}</span>
                        <span className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{s.flag.id}</span>
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums">+{s.flag.weight.toFixed(2)}</td>
                      <td className="py-2 pl-2 text-right">
                        <span className="font-display inline-block min-w-11 rounded-full bg-secondary px-2 py-0.5 text-center font-extrabold tabular-nums">
                          {s.running}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {r.score < last && <p>{t("capped", { n: r.score })}</p>}
            <p className="text-sm text-muted-foreground">{t("thresholds")}</p>
            <p className="text-sm text-muted-foreground">
              {t("timing", { e: r.timing_ms.engine.toFixed(1), t: r.timing_ms.total.toFixed(1) })}
              {r.timing_ms.ocr != null && <> · {t("timing_ocr", { o: r.timing_ms.ocr })}</>}
            </p>
          </div>

          {/* 2. Model: an optional second opinion that can only add quoted, checked signs */}
          {explainBody !== undefined && (
            <div className="space-y-3">
              <h4 className="flex items-center gap-2 text-[1.05rem] font-bold">
                {t("ai_part")}
                <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                  <Sparkles className="size-3" aria-hidden /> AI
                </span>
              </h4>
              <p className="text-muted-foreground">{t("ai_intro")}</p>
              {!explainBody ? (
                <p className="text-muted-foreground">{t("ai_not_text")}</p>
              ) : !ai ? (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    className="press flex h-11 items-center gap-2 rounded-full border-2 border-foreground px-4 font-semibold hover:bg-brand hover:text-brand-ink disabled:opacity-60"
                    disabled={aiBusy}
                    onClick={askAi}
                  >
                    {aiBusy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
                    {aiBusy ? t("ai_busy") : t("ai_btn")}
                  </button>
                  <p className="text-sm text-muted-foreground">{t("ai_sends")}</p>
                  {aiErr && (
                    <p className="text-v-scam-fg" role="alert">
                      {aiErr}
                    </p>
                  )}
                </div>
              ) : (
                <AiOpinion ai={ai} />
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function AiOpinion({ ai }: { ai: ExplainResult }) {
  const t = useT();
  const bi = useBi();
  const changed = ai.score_after !== ai.score_before;
  if (ai.ai_status === "unavailable") return <p className="text-muted-foreground" role="status">{t("ai_unavailable")}</p>;
  const V = VERDICT_STYLE[ai.verdict_after];
  return (
    <div className="space-y-3 rounded-2xl bg-well p-4" role="status">
      {ai.ai_status === "mock" && <p className="rounded-xl bg-v-warn-bg px-3 py-2 text-v-warn-fg">{t("ai_mock")}</p>}
      {changed ? (
        <div>
          <p className="font-display text-[1.6rem] font-extrabold tabular-nums">
            {ai.score_before} → <span className={V.text}>{ai.score_after}</span>
          </p>
          <p className="text-muted-foreground">
            {t("ai_score_change", { a: ai.score_before, b: ai.score_after })}{" "}
            <span className={cn("font-semibold", V.text)}>· {t(`verdict_${ai.verdict_after}` as StringKey)}</span>
          </p>
        </div>
      ) : (
        <p className="font-medium">{t("ai_same", { n: ai.score_before })}</p>
      )}
      {ai.ai_flags.length ? (
        <ul className="space-y-4">
          {ai.ai_flags.map((f) => (
            <FlagItem key={f.id} f={f} mark="var(--accent)" />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">{t("ai_none")}</p>
      )}
      {bi(ai.explanation) && <p className="leading-relaxed">{bi(ai.explanation)}</p>}
      {ai.model && (
        <p className="text-sm text-muted-foreground">
          {t("ai_model", { m: ai.model, ms: Math.round(Number(ai.timing_ms.ai ?? ai.timing_ms.total ?? 0)) })}
        </p>
      )}
    </div>
  );
}

/** The result as plain sentences, for reading aloud (both languages, so Hindi can fall back to English). */
export function spokenResult(r: CheckResult): { en: string; hi: string } {
  const one = (lang: Lang) => {
    const tr = (k: StringKey, v?: Record<string, string | number>) => translate(lang, k, v);
    const pick = (b: { en: string; hi: string }) => (lang === "hi" ? b.hi || b.en : b.en);
    const end = (x: string) => (/[.!?।]$/.test(x.trim()) ? x.trim() : x.trim() + (lang === "hi" ? "।" : "."));
    const parts = [end(tr(`verdict_${r.verdict}` as StringKey))];
    if (r.scam_type.id !== "none") parts.push(end(pick(r.scam_type)));
    if (r.verdict !== "not_sure") parts.push(tr("spoken_score", { n: r.score }));
    parts.push(end(pick(r.action)));
    if (r.verdict === "not_sure") parts.push(end(tr("not_sure_body")));
    const top = r.flags.filter((f) => f.weight > 0).slice(0, 3).map((f) => end(pick(f)));
    if (top.length) parts.push(tr("spoken_flags"), ...top);
    if (r.verdict === "low_risk" && !/PIN/.test(r.action.en)) parts.push(end(tr("pin_rule")));
    return parts.join(" ");
  };
  return { en: one("en"), hi: one("hi") };
}

/** Big "Listen" button: reads the result aloud on the device. Hidden where there is no speech synthesis. */
function ListenButton({ r }: { r: CheckResult }) {
  const t = useT();
  const lang = useLang();
  const supported = useTtsSupported();
  const hasHindi = useHasVoice("hi");
  const speaking = useSpeakingId() === r.check_id;
  if (!supported) return null;
  return (
    <>
      <button
        type="button"
        className="press flex h-11 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary-hover"
        aria-pressed={speaking}
        onClick={() => (speaking ? stopSpeaking() : speakBi(r.check_id, spokenResult(r), lang))}
      >
        {speaking ? <Square className="size-4 fill-current" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}
        {speaking ? t("listen_stop") : t("listen_btn")}
      </button>
      {lang === "hi" && !hasHindi && <p className="w-full text-sm text-foreground/80">{t("no_hindi_voice")}</p>}
    </>
  );
}

/** "Read results aloud" switch: the same preference as on the home screen. */
export function ReadAloudSwitch({ className }: { className?: string }) {
  const t = useT();
  const readAloud = useReadAloud();
  const supported = useTtsSupported();
  if (!supported) return null;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={readAloud}
      onClick={() => setReadAloud(!readAloud)}
      className={cn("press flex h-11 items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-4 font-semibold", className)}
    >
      <span className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200", readAloud ? "bg-primary" : "bg-input")} aria-hidden>
        <span
          className={cn(
            "absolute top-1 size-5 rounded-full bg-card shadow transition-[left] duration-200",
            readAloud ? "left-6" : "left-1",
          )}
        />
      </span>
      {t("read_aloud_toggle")}
    </button>
  );
}

function UpiPanel({ r }: { r: CheckResult }) {
  const t = useT();
  const u = r.upi!;
  const rows: [string, React.ReactNode][] = [[t("app_behind"), u.psp.app ?? t("unknown_app")]];
  if (u.payee_name) rows.push([t("name_shown"), <span key="n">{u.payee_name} <span className="text-muted-foreground">({t("name_unverified")})</span></span>]);
  if (u.amount != null) rows.push([t("amount"), <span key="a" className="font-display text-[1.2rem] font-extrabold">₹{u.amount.toLocaleString("en-IN")}</span>]);
  if (u.note) rows.push([t("note"), u.note]);
  if (u.scheme === "pay" || u.scheme === "mandate") rows.push([t("account_type"), <span key="m" className="font-semibold">{u.is_merchant ? t("merchant") : t("personal")}</span>]);
  return (
    <section className="rounded-[1.5rem] bg-card p-5">
      <h3 className="font-display text-[1.35rem] font-extrabold tracking-[-0.02em]">{t("payment_details")}</h3>
      <p className="mt-3 text-sm text-muted-foreground">{t("pays_to")}</p>
      <p className="font-mono text-[1.1rem] font-semibold [overflow-wrap:anywhere]">{u.payee_vpa}</p>
      <dl className="mt-3 space-y-2 text-[0.95rem]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-3">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-right [overflow-wrap:anywhere]">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 rounded-xl bg-accent p-3 text-[0.95rem] font-semibold leading-snug text-accent-foreground">{t("qr_takes_money")}</p>
    </section>
  );
}

function Community({ r }: { r: CheckResult }) {
  const t = useT();
  if (!r.targets.length) return null;
  return (
    <section className="rounded-[1.5rem] bg-card p-5">
      <h3 className="font-display flex items-center gap-2 text-[1.35rem] font-extrabold tracking-[-0.02em]">
        <Users className="size-5" aria-hidden /> {t("community")}
      </h3>
      <ul className="mt-3 space-y-2.5 text-[0.95rem]">
        {r.targets.map((x) => {
          const hot = x.community_status === "community" || x.community_status === "confirmed";
          return (
            <li key={x.type + x.value} className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-semibold [overflow-wrap:anywhere]">{x.value}</span>
              <span className={cn("rounded-full px-2.5 py-0.5 text-sm font-semibold", hot ? "bg-v-scam-bg text-v-scam-fg" : "bg-secondary text-muted-foreground")}>
                {t(`status_${x.community_status}` as StringKey, { n: x.reports })}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Score out of 100 on a bar with the 40 and 70 verdict lines. not_sure shows "?" and no fill. */
function ScoreBox({ r }: { r: CheckResult }) {
  const t = useT();
  const v = VERDICT_STYLE[r.verdict];
  const notSure = r.verdict === "not_sure";
  const n = useCountUp(notSure ? 0 : r.score, r.check_id);
  return (
    <div
      className="rounded-[1.25rem] bg-card/80 p-4 text-foreground"
      role="img"
      aria-label={notSure ? `${t("risk_score")}: ?` : `${t("risk_score")}: ${r.score} / 100`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">{t("risk_score")}</span>
        <span className={cn("font-display text-[2.6rem] font-extrabold leading-none tabular-nums", v.text)}>{notSure ? "?" : n}</span>
      </div>
      <div className="relative mt-3 h-3 rounded-full bg-track" aria-hidden>
        {!notSure && <div className={cn("m-fill absolute inset-y-0 left-0 rounded-full", v.bar)} style={{ width: `${Math.max(r.score, 2)}%` }} />}
        {[40, 70].map((m) => (
          <span key={m} className="absolute -top-1 h-5 w-0.5 rounded bg-foreground" style={{ left: `${m}%` }} />
        ))}
      </div>
      <div className="relative mt-1 h-4 text-xs font-medium tabular-nums" aria-hidden>
        <span className="absolute left-0">0</span>
        <span className="absolute left-[40%] -translate-x-1/2">40</span>
        <span className="absolute left-[70%] -translate-x-1/2">70</span>
        <span className="absolute right-0">100</span>
      </div>
    </div>
  );
}

export type ResultActions = {
  onReport?: () => void;
  onAnother?: () => void;
  onRetake?: () => void;
  onPasteInstead?: () => void;
  onWrong?: () => void;
};

/** The signboard verdict: action first (in both languages), score on the 40/70 bar, then flags with evidence. */
export function ResultCard({
  r,
  actions = {},
  compact = false,
  explainBody,
  onExplained,
}: {
  r: CheckResult;
  actions?: ResultActions;
  compact?: boolean;
  /** What /explain should re-read; null = no text to send (the AI part says so). */
  explainBody?: ExplainSource;
  onExplained?: (scoreAfter: number) => void;
}) {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const other: Lang = lang === "en" ? "hi" : "en";
  const v = VERDICT_STYLE[r.verdict];
  const notSure = r.verdict === "not_sure";
  const weighted = r.flags.filter((f) => f.weight > 0);
  const info = r.flags.filter((f) => f.weight === 0);
  const actionText = bi(r.action);
  const otherAction = r.action[other];
  const showPinRule = r.verdict === "low_risk" && !/PIN/.test(r.action.en);
  const word = t(`verdict_${r.verdict}` as StringKey);
  const stop = notSure ? "?" : lang === "en" ? "." : "";

  return (
    <article className="@container space-y-8" lang={lang}>
      {/* 1. The signboard: verdict word, the one action (both languages), score */}
      <section className={cn("m-board overflow-hidden rounded-[2rem] px-5 pb-6 pt-5 @3xl:px-10 @3xl:pb-9 @3xl:pt-8", v.field)} role="status">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 text-[0.95rem] font-semibold">
          <p>{r.scam_type.id !== "none" && bi(r.scam_type)}</p>
          {!notSure && (
            <p className="font-medium">
              {t("confidence")}: {t(`conf_${r.confidence}` as StringKey)}
            </p>
          )}
        </div>
        <p
          className={cn(
            "font-display m-word mt-1 font-extrabold tracking-[-0.035em] [overflow-wrap:anywhere]",
            lang === "hi" ? "leading-[1.15]" : "leading-[0.9]",
          )}
          // Short words ("Scam.") fill the board on a phone; long ones ("Suspicious.") still fit on one line.
          style={{ fontSize: `clamp(2.4rem, ${Math.min(34, 190 / (word.length + stop.length)).toFixed(1)}cqi, ${lang === "hi" ? 8 : 10.5}rem)` }}
        >
          {word}
          <span aria-hidden>{stop}</span>
        </p>

        <div className={cn("mt-5 grid gap-5", "@3xl:grid-cols-[minmax(0,1fr)_17rem] @3xl:items-end")}>
          <div className="text-foreground">
            <h2 className="text-[1.45rem] font-bold leading-snug @3xl:text-[1.9rem]">{actionText}</h2>
            {otherAction && otherAction !== actionText && (
              <p lang={other} className="mt-2 text-[1.05rem] leading-snug text-foreground/80">
                {otherAction}
              </p>
            )}
            {notSure && <p className="mt-3 text-[1.05rem] font-bold">{t("not_sure_body")}</p>}
            {showPinRule && <p className="mt-3 text-[1.05rem] font-semibold">{t("pin_rule")}</p>}
          </div>
          <ScoreBox r={r} />
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2 text-foreground">
          <ListenButton r={r} />
          <ReadAloudSwitch className="bg-card/70" />
        </div>
      </section>

      {notSure && (actions.onRetake || actions.onPasteInstead) && (
        <div className="flex flex-wrap gap-2">
          {actions.onPasteInstead && (
            <button type="button" className="press h-11 rounded-full bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary-hover" onClick={actions.onPasteInstead}>
              {t("paste_instead")}
            </button>
          )}
          {actions.onRetake && (
            <button type="button" className="press h-11 rounded-full border-2 border-foreground px-5 font-semibold hover:bg-brand hover:text-brand-ink" onClick={actions.onRetake}>
              {t("retake")}
            </button>
          )}
        </div>
      )}

      <div className={cn("grid gap-8", !compact && "@4xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]")}>
        {/* 2. Red flags with the words that triggered them, then plain notes */}
        <div className="space-y-6">
          {weighted.length > 0 ? (
            <section>
              <h3 className="font-display text-[1.9rem] font-extrabold tracking-[-0.03em]">{t("red_flags")}</h3>
              <ol className="mt-4 space-y-5">
                {weighted.map((f, i) => (
                  <FlagItem key={f.id} f={f} mark={v.mark} delay={380 + i * 70} />
                ))}
              </ol>
            </section>
          ) : (
            !notSure && info.length === 0 && <p className="font-display text-[1.5rem] font-extrabold tracking-[-0.02em]">{t("no_flags")}</p>
          )}
          {info.length > 0 && (
            <ul className="space-y-3">
              {info.map((f) => (
                <li key={f.id} className="rounded-2xl bg-card p-4">
                  <FlagBody f={f} />
                </li>
              ))}
            </ul>
          )}
          <p className="max-w-[62ch] text-[1.05rem] leading-relaxed text-muted-foreground">{bi(r.explanation)}</p>
          {r.extracted.ocr_text && (
            <details className="rounded-2xl bg-card p-4 text-sm">
              <summary className="cursor-pointer font-semibold">{t("extracted_text")}</summary>
              <pre className="mt-2 whitespace-pre-wrap font-mono text-muted-foreground">{r.extracted.ocr_text}</pre>
            </details>
          )}
        </div>

        {/* 3. Where the money goes, and what other people reported */}
        {(r.upi || r.targets.length > 0) && (
          <div className="space-y-6">
            {r.upi && <UpiPanel r={r} />}
            <Community r={r} />
          </div>
        )}
      </div>

      {!notSure && <HowScored key={r.check_id} r={r} explainBody={explainBody} onExplained={onExplained} />}

      {(actions.onReport || actions.onAnother || actions.onWrong) && (
        <div className="flex flex-wrap gap-2 text-[0.95rem] font-semibold">
          {actions.onReport && (
            <button
              type="button"
              className="press flex h-12 items-center gap-2 rounded-full bg-destructive px-5 text-primary-foreground hover:opacity-90"
              onClick={actions.onReport}
            >
              <FlagIcon className="size-5" aria-hidden /> {t("report_btn")}
            </button>
          )}
          {actions.onWrong && !notSure && (
            <button
              type="button"
              className="press flex h-12 items-center gap-2 rounded-full border-2 border-foreground px-5 hover:bg-brand hover:text-brand-ink"
              onClick={actions.onWrong}
            >
              <MessageSquareWarning className="size-5" aria-hidden /> {t("wrong_btn")}
            </button>
          )}
          {actions.onAnother && (
            <button type="button" className="press flex h-12 items-center gap-2 rounded-full px-5 underline underline-offset-4 hover:bg-secondary" onClick={actions.onAnother}>
              <RotateCcw className="size-5" aria-hidden /> {t("check_another")}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

/** An info note (weight 0): a calm card, never a red flag. */
function FlagBody({ f }: { f: Flag }) {
  const bi = useBi();
  return (
    <>
      <div className="mb-1">
        <SeverityChip s={f.severity} />
      </div>
      <p className="text-[1.05rem] leading-snug">{bi(f)}</p>
      {f.evidence && <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">“{f.evidence}”</p>}
    </>
  );
}
