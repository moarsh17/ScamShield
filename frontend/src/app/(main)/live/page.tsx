"use client";

import { Activity, ClipboardCheck, EyeOff, Gauge as GaugeIcon, Radio, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Dashboard } from "@/lib/api";
import { ApiError, api } from "@/lib/api";
import { useBi, useLang, useT } from "@/lib/prefs";
import type { StringKey } from "@/lib/strings";
import { cn } from "@/lib/utils";

const SCAM_LABEL: Record<string, { en: string; hi: string }> = {
  fake_kyc: { en: "Fake KYC", hi: "नकली KYC" },
  bill_disconnection: { en: "Bill cut threat", hi: "बिल काटने की धमकी" },
  refund_scan: { en: "Fake refund", hi: "नकली रिफंड" },
  prize_lottery: { en: "Fake prize", hi: "नकली इनाम" },
  mistaken_credit: { en: "Sent by mistake", hi: "गलती से भेजे" },
  otp_remote_access: { en: "OTP / screen share", hi: "OTP / स्क्रीन शेयर" },
  impersonation: { en: "Impersonation", hi: "नकली पहचान" },
  family_impersonation: { en: "Fake family/friend", hi: "नकली रिश्तेदार/दोस्त" },
  none: { en: "Other", hi: "अन्य" },
};

function fmtTime(iso: string, lang: string) {
  return new Date(iso).toLocaleTimeString(lang === "hi" ? "hi-IN" : "en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
  });
}

function Stat({ icon: Icon, label, value }: { icon: typeof Activity; label: string; value: string }) {
  return (
    <div className="rounded-[1.5rem] bg-card p-5">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden /> {label}
      </p>
      <p className="font-display mt-2 text-[2.8rem] font-extrabold leading-none tabular-nums">{value}</p>
    </div>
  );
}

export default function LivePage() {
  const t = useT();
  const bi = useBi();
  const lang = useLang();
  const [d, setD] = useState<Dashboard | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [lastOk, setLastOk] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    async function poll() {
      try {
        const x = await api.dashboard();
        if (!alive) return;
        setD(x);
        setErr(null);
        setLastOk(Date.now());
      } catch (e) {
        if (alive) setErr(e instanceof ApiError ? e.detail : t("error_generic"));
      }
    }
    poll();
    const id = window.setInterval(poll, 5000);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      alive = false;
      window.clearInterval(id);
      window.clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const max = Math.max(1, ...(d?.top_scam_types.map((x) => x.count) ?? [1]));
  const ago = lastOk && now ? Math.max(0, Math.round((now - lastOk) / 1000)) : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 pb-16 pt-4 sm:px-8 sm:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[2.4rem] font-extrabold leading-[1.02] tracking-[-0.022em] sm:text-[3.4rem]">{t("live_title")}</h1>
          <p className="mt-1 text-muted-foreground">{t("live_sub")}</p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {d?.includes_sample_data && (
            <span className="rounded-full border border-v-warn-arc/50 bg-v-warn-bg px-3 py-1 font-medium text-v-warn-fg">{t("sample_data")}</span>
          )}
          {lastOk && (
            <span className="flex items-center gap-1.5 text-muted-foreground" aria-live="off">
              <Radio className="size-4 text-v-low-fg" aria-hidden /> {t("updated_ago", { s: ago })}
            </span>
          )}
        </div>
      </div>

      {err && (
        <p className="rounded-2xl bg-v-scam-bg px-4 py-3 text-v-scam-fg" role="alert">
          {err}
        </p>
      )}

      {d && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat icon={ShieldAlert} label={t("reports_today")} value={String(d.totals.reports_today)} />
            <Stat icon={Activity} label={t("checks_today")} value={String(d.totals.checks_today)} />
            <Stat icon={GaugeIcon} label={t("p95")} value={d.totals.check_p95_ms == null ? "—" : `${Math.round(d.totals.check_p95_ms)} ms`} />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <section className="rounded-[1.5rem] bg-card p-5">
              <h2 className="mb-4 font-display text-[1.35rem] font-extrabold tracking-[-0.02em]">{t("top_types")}</h2>
              {d.top_scam_types.length ? (
                <ul className="space-y-3">
                  {d.top_scam_types.map((x) => (
                    <li key={x.id} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3 sm:grid-cols-[minmax(0,11rem)_1fr_auto]">
                      <span className="truncate text-[0.95rem]" title={bi(x)}>
                        {bi(x)}
                      </span>
                      <span className="h-6 rounded-full bg-track">
                        <span className="block h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${(x.count / max) * 100}%` }} />
                      </span>
                      <span className="w-8 text-right font-semibold tabular-nums">{x.count}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">{t("nothing_yet")}</p>
              )}
            </section>

            <div className="space-y-6">
              <section className="rounded-[1.5rem] bg-card p-5">
                <h2 className="mb-3 font-display text-[1.35rem] font-extrabold tracking-[-0.02em]">{t("new_today")}</h2>
                {d.new_targets_today.length ? (
                  <ul className="divide-y">
                    {d.new_targets_today.map((x) => (
                      <li key={x.type + x.display + x.first_seen} className="flex items-center gap-3 py-2.5">
                        {x.masked ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="flex min-w-0 flex-1 items-center gap-2 font-mono text-muted-foreground" tabIndex={0}>
                                <EyeOff className="size-4 shrink-0" aria-label={t("masked_tip")} />
                                <span className="truncate">{x.display}</span>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-64">{t("masked_tip")}</TooltipContent>
                          </Tooltip>
                        ) : (
                          <span className="min-w-0 flex-1 truncate font-mono font-semibold">{x.display}</span>
                        )}
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold",
                            x.status === "community" || x.status === "confirmed" ? "bg-v-scam-bg text-v-scam-fg" : "bg-muted text-muted-foreground",
                          )}
                        >
                          {t(`status_${x.status}` as StringKey, { n: x.reports })}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">{t("nothing_yet")}</p>
                )}
              </section>

              <section className="rounded-[1.5rem] bg-card p-5">
                <h2 className="mb-3 font-display text-[1.35rem] font-extrabold tracking-[-0.02em]">{t("recent")}</h2>
                <ul className="space-y-2 text-[0.95rem]">
                  {d.recent_reports.map((x, i) => (
                    <li key={x.at + i} className="flex items-baseline gap-3">
                      <span className="w-14 shrink-0 font-mono text-sm text-muted-foreground tabular-nums">{fmtTime(x.at, lang)}</span>
                      <span className="shrink-0 rounded-full bg-accent px-2 text-sm text-accent-foreground">{bi(SCAM_LABEL[x.scam_type] ?? SCAM_LABEL.none)}</span>
                      <span className="min-w-0 truncate font-mono text-sm">{x.target_display}</span>
                    </li>
                  ))}
                  {!d.recent_reports.length && <li className="text-muted-foreground">{t("nothing_yet")}</li>}
                </ul>
              </section>
            </div>
          </div>
        </>
      )}

      <p className="text-right">
        <Link href="/review" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-2 hover:text-primary hover:underline">
          <ClipboardCheck className="size-4" aria-hidden /> {t("rv_link")}
        </Link>
      </p>
    </div>
  );
}
