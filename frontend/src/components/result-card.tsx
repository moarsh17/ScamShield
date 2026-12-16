"use client";

import { AlertOctagon, AlertTriangle, ChevronDown, CircleHelp, Flag as FlagIcon, RotateCcw, ShieldAlert, Users } from "lucide-react";
import { useState } from "react";
import { Gauge, useReveal } from "@/components/gauge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CheckResult, Flag, Severity, Verdict } from "@/lib/api";
import { scoreSteps } from "@/lib/api";
import { useBi, useLang, useT } from "@/lib/prefs";
import type { StringKey } from "@/lib/strings";
import { cn } from "@/lib/utils";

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
        <p className="text-[1rem] leading-snug">{bi(f)}</p>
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

function WhyScore({ r }: { r: CheckResult }) {
  const t = useT();
  const steps = scoreSteps(r.flags);
  const last = steps[steps.length - 1]?.running ?? 0;
  const [open, setOpen] = useState(false);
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
        <div className="space-y-3 border-t px-4 py-3 text-sm">
          <p className="text-muted-foreground">{t("why_intro")}</p>
          <table className="w-full text-left">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 font-medium">Flag</th>
                <th className="py-1 text-right font-medium">{t("weight")}</th>
                <th className="py-1 text-right font-medium">{t("running")}</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {steps.map((s) => (
                <tr key={s.flag.id} className="border-t">
                  <td className="py-1">{s.flag.id}</td>
                  <td className="py-1 text-right">{s.flag.weight.toFixed(2)}</td>
                  <td className="py-1 text-right">{s.running}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {r.score < last && <p>{t("capped", { n: r.score })}</p>}
          <p className="text-muted-foreground">
            {t("timing", { e: r.timing_ms.engine.toFixed(1), t: r.timing_ms.total.toFixed(1) })}
            {r.timing_ms.ocr != null && <> · {t("timing_ocr", { o: r.timing_ms.ocr })}</>}
          </p>
        </div>
      )}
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
};

/** The structured verdict card: action first, then gauge, then flags with evidence. */
export function ResultCard({ r, actions = {}, compact = false }: { r: CheckResult; actions?: ResultActions; compact?: boolean }) {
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
        <div className="space-y-1">
          <p className={cn("text-sm font-semibold uppercase tracking-wide", v.text)}>
            {t(`verdict_${r.verdict}` as StringKey)}
            {r.scam_type.id !== "none" && <> · {bi(r.scam_type)}</>}
          </p>
          <p className={cn("text-2xl font-bold leading-snug sm:text-[1.7rem]", v.text)}>{actionText}</p>
          {notSure && <p className={cn("text-[1rem]", v.text)}>{t("not_sure_body")}</p>}
          {showPinRule && <p className={cn("text-[1rem]", v.text)}>{t("pin_rule")}</p>}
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
          {!notSure && <WhyScore r={r} />}
        </div>
      </div>

      {(actions.onReport || actions.onAnother) && (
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
        </div>
      )}
    </article>
  );
}
