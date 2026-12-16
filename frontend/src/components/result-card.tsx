"use client";

import {
  AlertOctagon,
  AlertTriangle,
  ChevronDown,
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
import { useState } from "react";
import { Gauge, useReveal } from "@/components/gauge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CheckBody, CheckResult, ExplainResult, Flag, Severity, Verdict } from "@/lib/api";
import { ApiError, api, scoreSteps } from "@/lib/api";
import { type Lang, translate, useBi, useLang, useT } from "@/lib/prefs";
import type { StringKey } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { speakBi, stopSpeaking, useHasVoice, useSpeakingId, useTtsSupported } from "@/lib/voice";

export const VERDICT_STYLE: Record<Verdict, { box: string; text: string; icon: typeof AlertOctagon }> = {
  scam: { box: "bg-v-scam-bg border-v-scam-arc/40", text: "text-v-scam-fg", icon: AlertOctagon },
  suspicious: { box: "bg-v-warn-bg border-v-warn-arc/40", text: "text-v-warn-fg", icon: AlertTriangle },
  not_sure: { box: "bg-v-warn-bg border-v-warn-arc/40", text: "text-v-warn-fg", icon: CircleHelp },
  low_risk: { box: "bg-v-low-bg border-v-low-arc/40", text: "text-v-low-fg", icon: ShieldAlert },
};

const SEV_STYLE: Record<Severity, string> = {
  critical: "bg-v-scam-bg text-v-scam-fg border-v-scam-arc/50",
  high: "bg-v-scam-bg text-v-scam-fg border-v-scam-arc/30",
  medium: "bg-v-warn-bg text-v-warn-fg border-v-warn-arc/40",
  low: "bg-muted text-muted-foreground border-border",
  info: "bg-muted text-muted-foreground border-border",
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
    <span className={cn("inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-semibold", SEV_STYLE[s])}>
      {bi(SEV_LABEL[s])}
    </span>
  );
}

function FlagItem({ f, visible }: { f: Flag; visible: boolean }) {
  const bi = useBi();
  const t = useT();
  const fromAi = f.id.startsWith("ai_");
  return (
    <li
      className={cn(
        "rounded-xl border bg-card p-4",
        visible ? "opacity-100" : "opacity-0",
      )}
      aria-hidden={!visible}
    >
      <div className="flex items-start gap-3">
        <SeverityChip s={f.severity} />
        <p className="flex-1 text-[1rem] leading-snug">{bi(f)}</p>
        {fromAi && <SourceChip ai label={t("source_ai")} />}
      </div>
      {f.evidence && (
        <p className="mt-2 rounded-lg bg-muted px-3 py-2 font-mono text-sm text-muted-foreground break-words">
          <span className="select-none">“</span>
          <mark className="bg-transparent text-foreground">{f.evidence}</mark>
          <span className="select-none">”</span>
        </p>
      )}
    </li>
  );
}

function SourceChip({ ai, label }: { ai?: boolean; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold",
        ai ? "border-primary/40 bg-secondary text-secondary-foreground" : "border-border bg-muted text-muted-foreground",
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
    <div className="rounded-xl border bg-card">
      <button
        className="flex w-full items-center justify-between px-4 py-3 text-left font-medium"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        {t("why_score")}
        <ChevronDown className={cn("size-5 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div className="space-y-5 border-t px-4 py-4 text-sm">
          {/* 1. Rules: these alone decide the score shown above */}
          <section className="space-y-3">
            <h4 className="font-semibold">{t("rules_part")}</h4>
            <p className="text-muted-foreground">{t("why_intro")}</p>
            {steps.length > 0 && (
              <table className="w-full text-left">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-1 font-medium">{t("flag_col")}</th>
                    <th className="py-1 text-right font-medium">{t("weight")}</th>
                    <th className="w-24 py-1 text-right font-medium sm:w-32">{t("running")}</th>
                  </tr>
                </thead>
                <tbody>
                  {steps.map((s) => (
                    <tr key={s.flag.id} className="border-t align-top">
                      <td className="py-2 pr-2">
                        <span className="block leading-snug">{bi(s.flag)}</span>
                        <span className="font-mono text-xs text-muted-foreground">{s.flag.id}</span>
                      </td>
                      <td className="py-2 text-right font-mono">+{s.flag.weight.toFixed(2)}</td>
                      <td className="py-2 pl-2">
                        <span className="flex items-center justify-end gap-2">
                          <span className="hidden h-2 w-14 rounded-full bg-muted sm:block" aria-hidden>
                            <span className="block h-full rounded-full bg-primary" style={{ width: `${s.running}%` }} />
                          </span>
                          <span className="w-7 text-right font-mono font-semibold tabular-nums">{s.running}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {r.score < last && <p>{t("capped", { n: r.score })}</p>}
            <p className="text-muted-foreground">{t("thresholds")}</p>
            <p className="text-muted-foreground">
              {t("timing", { e: r.timing_ms.engine.toFixed(1), t: r.timing_ms.total.toFixed(1) })}
              {r.timing_ms.ocr != null && <> · {t("timing_ocr", { o: r.timing_ms.ocr })}</>}
            </p>
          </section>

          {/* 2. Model: an optional second opinion that can only add quoted, checked signs */}
          {explainBody !== undefined && (
          <section className="space-y-3 border-t pt-4">
            <h4 className="flex items-center gap-2 font-semibold">
              <Sparkles className="size-4 text-primary" aria-hidden /> {t("ai_part")}
            </h4>
            <p className="text-muted-foreground">{t("ai_intro")}</p>
            {!explainBody ? (
              <p className="text-muted-foreground">{t("ai_not_text")}</p>
            ) : !ai ? (
              <div className="space-y-1.5">
                <Button variant="outline" className="h-11 gap-2 px-4 text-[0.95rem]" disabled={aiBusy} onClick={askAi}>
                  {aiBusy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
                  {aiBusy ? t("ai_busy") : t("ai_btn")}
                </Button>
                <p className="text-xs text-muted-foreground">{t("ai_sends")}</p>
                {aiErr && (
                  <p className="text-v-scam-fg" role="alert">
                    {aiErr}
                  </p>
                )}
              </div>
            ) : (
              <AiOpinion ai={ai} />
            )}
          </section>
          )}
        </div>
      )}
    </div>
  );
}

function AiOpinion({ ai }: { ai: ExplainResult }) {
  const t = useT();
  const bi = useBi();
  const changed = ai.score_after !== ai.score_before;
  if (ai.ai_status === "unavailable") return <p className="text-muted-foreground" role="status">{t("ai_unavailable")}</p>;
  const V = VERDICT_STYLE[ai.verdict_after];
  return (
    <div className="space-y-3" role="status">
      {ai.ai_status === "mock" && <p className="rounded-lg bg-v-warn-bg px-3 py-2 text-v-warn-fg">{t("ai_mock")}</p>}
      <p className={cn("rounded-lg border px-3 py-2 font-medium", changed ? V.box : "bg-muted")}>
        {changed ? (
          <>
            {t("ai_score_change", { a: ai.score_before, b: ai.score_after })}{" "}
            <span className={V.text}>· {t(`verdict_${ai.verdict_after}` as StringKey)}</span>
          </>
        ) : (
          t("ai_same", { n: ai.score_before })
        )}
      </p>
      {ai.ai_flags.length ? (
        <ul className="space-y-2">
          {ai.ai_flags.map((f) => (
            <FlagItem key={f.id} f={f} visible />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">{t("ai_none")}</p>
      )}
      {bi(ai.explanation) && <p className="leading-relaxed">{bi(ai.explanation)}</p>}
      {ai.model && (
        <p className="text-xs text-muted-foreground">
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
function ListenButton({ r, className }: { r: CheckResult; className?: string }) {
  const t = useT();
  const lang = useLang();
  const supported = useTtsSupported();
  const hasHindi = useHasVoice("hi");
  const speaking = useSpeakingId() === r.check_id;
  if (!supported) return null;
  return (
    <div className={cn("space-y-1", className)}>
      <Button
        variant="outline"
        className="h-11 gap-2 bg-background/70 px-4 text-base"
        aria-pressed={speaking}
        onClick={() => (speaking ? stopSpeaking() : speakBi(r.check_id, spokenResult(r), lang))}
      >
        {speaking ? <Square className="size-4 fill-current" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}
        {speaking ? t("listen_stop") : t("listen_btn")}
      </Button>
      {lang === "hi" && !hasHindi && <p className="text-xs text-muted-foreground">{t("no_hindi_voice")}</p>}
    </div>
  );
}

function UpiPanel({ r }: { r: CheckResult }) {
  const t = useT();
  const u = r.upi!;
  const rows: [string, React.ReactNode][] = [
    [t("pays_to"), <span key="v" className="font-mono">{u.payee_vpa}</span>],
    [t("app_behind"), u.psp.app ?? t("unknown_app")],
  ];
  if (u.payee_name) rows.push([t("name_shown"), <span key="n">{u.payee_name} <span className="text-muted-foreground">({t("name_unverified")})</span></span>]);
  if (u.amount != null) rows.push([t("amount"), `₹${u.amount.toLocaleString("en-IN")}`]);
  if (u.note) rows.push([t("note"), u.note]);
  if (u.scheme === "pay" || u.scheme === "mandate") rows.push([t("account_type"), u.is_merchant ? t("merchant") : t("personal")]);
  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-2 font-semibold">{t("payment_details")}</h3>
      <p className="mb-2 text-sm font-medium text-v-scam-fg">{t("qr_takes_money")}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[0.95rem]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="[overflow-wrap:anywhere]">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Community({ r }: { r: CheckResult }) {
  const t = useT();
  if (!r.targets.length) return null;
  return (
    <div className="rounded-xl border bg-card p-4">
      <h3 className="mb-2 flex items-center gap-2 font-semibold">
        <Users className="size-4" aria-hidden /> {t("community")}
      </h3>
      <ul className="space-y-1.5 text-[0.95rem]">
        {r.targets.map((x) => (
          <li key={x.type + x.value} className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-mono break-all">{x.value}</span>
            <span className={cn("text-sm", x.community_status === "community" || x.community_status === "confirmed" ? "font-semibold text-v-scam-fg" : "text-muted-foreground")}>
              {t(`status_${x.community_status}` as StringKey, { n: x.reports })}
            </span>
          </li>
        ))}
      </ul>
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

/** The structured verdict card: action first, then gauge, then flags with evidence. */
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
  const v = VERDICT_STYLE[r.verdict];
  const Icon = v.icon;
  const notSure = r.verdict === "not_sure";
  const weighted = r.flags.filter((f) => f.weight > 0);
  const info = r.flags.filter((f) => f.weight === 0);
  const shown = useReveal(notSure ? 0 : weighted.length, r.check_id);
  const actionText = bi(r.action);
  const showPinRule = r.verdict === "low_risk" && !/PIN/.test(r.action.en);

  return (
    <article className="space-y-5" lang={lang}>
      {/* 1. The one action, big, in the verdict colour */}
      <div className={cn("flex items-start gap-4 rounded-2xl border-2 p-5 sm:p-6", v.box)} role="status">
        <Icon className={cn("mt-1 size-9 shrink-0", v.text)} aria-hidden />
        <div className="min-w-0 flex-1 space-y-1">
          <p className={cn("text-sm font-semibold uppercase tracking-wide", v.text)}>
            {t(`verdict_${r.verdict}` as StringKey)}
            {r.scam_type.id !== "none" && <> · {bi(r.scam_type)}</>}
          </p>
          <p className={cn("text-2xl font-bold leading-snug sm:text-[1.7rem]", v.text)}>{actionText}</p>
          {notSure && <p className={cn("text-[1rem]", v.text)}>{t("not_sure_body")}</p>}
          {showPinRule && <p className={cn("text-[1rem]", v.text)}>{t("pin_rule")}</p>}
          <ListenButton r={r} className="pt-2" />
        </div>
      </div>

      {notSure && (actions.onRetake || actions.onPasteInstead) && (
        <div className="flex flex-wrap gap-3">
          {actions.onRetake && (
            <Button variant="outline" className="h-11 px-4 text-base" onClick={actions.onRetake}>
              {t("retake")}
            </Button>
          )}
          {actions.onPasteInstead && (
            <Button className="h-11 px-4 text-base" onClick={actions.onPasteInstead}>
              {t("paste_instead")}
            </Button>
          )}
        </div>
      )}

      <div className={cn("grid gap-5", !compact && "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]")}>
        {/* 2. Gauge + verdict */}
        <div className="space-y-4">
          {!notSure && (
            <div className="rounded-2xl border bg-card p-5">
              <Gauge flags={r.flags} finalScore={r.score} shown={shown} label={t("risk_score")} />
              <div className="mt-3 flex flex-wrap justify-center gap-2 text-sm">
                <Badge variant="outline" className="h-7 px-3 text-sm">
                  {t("confidence")}: {t(`conf_${r.confidence}` as StringKey)}
                </Badge>
              </div>
            </div>
          )}
          {r.upi && <UpiPanel r={r} />}
          <Community r={r} />
        </div>

        {/* 3. Red flags, revealed with the gauge */}
        <div className="space-y-4">
          <div>
            <h3 className="mb-3 text-lg font-semibold">{t("red_flags")}</h3>
            {weighted.length === 0 && info.length === 0 ? (
              <p className="text-muted-foreground">{t("no_flags")}</p>
            ) : (
              <ul className="space-y-3">
                {weighted.map((f, i) => (
                  <FlagItem key={f.id} f={f} visible={i < shown} />
                ))}
                {info.map((f) => (
                  <FlagItem key={f.id} f={f} visible />
                ))}
              </ul>
            )}
          </div>
          <p className="text-[1rem] leading-relaxed">{bi(r.explanation)}</p>
          {r.extracted.ocr_text && (
            <details className="rounded-xl border bg-card p-4 text-sm">
              <summary className="cursor-pointer font-medium">{t("extracted_text")}</summary>
              <pre className="mt-2 whitespace-pre-wrap font-mono text-muted-foreground">{r.extracted.ocr_text}</pre>
            </details>
          )}
          {!notSure && <HowScored key={r.check_id} r={r} explainBody={explainBody} onExplained={onExplained} />}
        </div>
      </div>

      {(actions.onReport || actions.onAnother || actions.onWrong) && (
        <div className="flex flex-wrap gap-3 border-t pt-5">
          {actions.onAnother && (
            <Button className="h-12 gap-2 px-5 text-base" onClick={actions.onAnother}>
              <RotateCcw className="size-5" aria-hidden /> {t("check_another")}
            </Button>
          )}
          {actions.onReport && (
            <Button
              variant="outline"
              className="h-12 gap-2 border-v-scam-arc/50 px-5 text-base text-v-scam-fg hover:bg-v-scam-bg hover:text-v-scam-fg"
              onClick={actions.onReport}
            >
              <FlagIcon className="size-5" aria-hidden /> {t("report_btn")}
            </Button>
          )}
          {actions.onWrong && !notSure && (
            <Button variant="ghost" className="h-12 gap-2 px-4 text-base text-muted-foreground sm:ml-auto" onClick={actions.onWrong}>
              <MessageSquareWarning className="size-5" aria-hidden /> {t("wrong_btn")}
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
