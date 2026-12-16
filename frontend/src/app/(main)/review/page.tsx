"use client";

// False-positive review screen. People tap "Is this result wrong?" on a result; reviewers see the
// cases here (no message text is ever stored), see which red flags keep showing up in disputed
// results, and accept or reject each case. Nothing here changes a score: accepted cases are fixed
// in the data files and added to the test set by hand.

import { CheckCircle2, CircleDot, KeyRound, Loader2, RotateCcw, ShieldAlert, ShieldQuestion, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SeverityChip, VERDICT_STYLE } from "@/components/result-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PackRule, ReviewItem, ReviewList, ReviewStatus } from "@/lib/api";
import { ApiError, api } from "@/lib/api";
import { useLang, useT } from "@/lib/prefs";
import type { StringKey } from "@/lib/strings";
import { cn } from "@/lib/utils";

const TOKEN_KEY = "review_token";
type Filter = ReviewStatus | "all";
const FILTERS: Filter[] = ["open", "accepted", "rejected", "all"];

function fmtWhen(iso: string, lang: string) {
  return new Date(iso).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

function Stat({ icon: Icon, label, value, tone }: { icon: typeof ShieldAlert; label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-[1.5rem] bg-card p-5">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className={cn("size-4", tone)} aria-hidden /> {label}
      </p>
      <p className="font-display mt-2 text-[2.8rem] font-extrabold leading-none tabular-nums">{value}</p>
    </div>
  );
}

function CaseCard({
  item,
  rules,
  currentPack,
  onUpdate,
}: {
  item: ReviewItem;
  rules: Record<string, PackRule>;
  currentPack: string;
  onUpdate: (id: string, status: ReviewStatus, note: string) => Promise<void>;
}) {
  const t = useT();
  const lang = useLang();
  const [note, setNote] = useState(item.reviewer_note ?? "");
  const [busy, setBusy] = useState<ReviewStatus | null>(null);
  const V = VERDICT_STYLE[item.verdict];
  const fp = item.kind === "false_positive";

  async function act(status: ReviewStatus) {
    setBusy(status);
    try {
      await onUpdate(item.id, status, note);
    } finally {
      setBusy(null);
    }
  }

  return (
    <li className="space-y-3 rounded-[1.5rem] bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "rounded-full border px-2.5 py-0.5 text-sm font-semibold",
            fp ? "border-v-warn-arc/50 bg-v-warn-bg text-v-warn-fg" : "border-v-scam-arc/50 bg-v-scam-bg text-v-scam-fg",
          )}
        >
          {fp ? t("rv_said_safe") : t("rv_said_scam")}
        </span>
        <span className={cn("rounded-full border px-2.5 py-0.5 text-sm font-semibold", V.box, V.text)}>
          {t(`verdict_${item.verdict}` as StringKey)} · {item.score}
        </span>
        {item.ai_score != null && (
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-sm text-accent-foreground">
            {t("rv_ai", { n: item.ai_score })}
          </span>
        )}
        <span className="rounded bg-muted px-1.5 text-sm text-muted-foreground">{t(`ik_${item.input_kind}` as StringKey)}</span>
        <span className="ml-auto font-mono text-sm text-muted-foreground tabular-nums">{fmtWhen(item.created_at, lang)}</span>
      </div>

      <p className="text-[1rem]">
        <span className="text-muted-foreground">{t("fb_reason")} </span>
        {t(`fbr_${item.reason}` as StringKey)}
        {item.scam_type !== "none" && <span className="text-muted-foreground"> · {item.scam_type}</span>}
      </p>

      {item.flags.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {item.flags.map((f) => {
            const rule = rules[f];
            return (
              <li key={f} className="flex items-center gap-1.5 rounded-full border-2 border-input bg-card px-2.5 py-1 text-sm">
                {rule && <SeverityChip s={rule.severity} />}
                <span className="font-mono">{f}</span>
                {rule && rule.weight > 0 && <span className="font-mono text-muted-foreground">{rule.weight.toFixed(2)}</span>}
              </li>
            );
          })}
        </ul>
      )}

      {item.target_value && (
        <p className="text-sm">
          <span className="text-muted-foreground">{t("rv_shared")}: </span>
          <span className="font-mono font-semibold break-all">{item.target_value}</span>
        </p>
      )}
      {item.pack_version !== currentPack && (
        <p className="text-sm text-v-warn-fg">{t("rv_old_pack", { v: item.pack_version })}</p>
      )}

      <div className="flex flex-wrap items-end gap-2 border-t pt-3">
        <label className="min-w-48 flex-1 space-y-1 text-sm">
          <span className="text-muted-foreground">{t("rv_note")}</span>
          <Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className="h-11 text-base" />
        </label>
        {item.status === "open" ? (
          <>
            <Button className="h-11 gap-2 px-4 text-[0.95rem]" disabled={!!busy} onClick={() => act("accepted")}>
              {busy === "accepted" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <CheckCircle2 className="size-4" aria-hidden />}
              {t("rv_accept")}
            </Button>
            <Button variant="outline" className="h-11 gap-2 px-4 text-[0.95rem]" disabled={!!busy} onClick={() => act("rejected")}>
              {busy === "rejected" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <XCircle className="size-4" aria-hidden />}
              {t("rv_reject")}
            </Button>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <span className={cn("text-sm font-semibold", item.status === "accepted" ? "text-primary" : "text-muted-foreground")}>
              {t(item.status === "accepted" ? "rv_accepted" : "rv_rejected")}
              {item.reviewed_at && <> · {t("rv_reviewed", { t: fmtWhen(item.reviewed_at, lang) })}</>}
            </span>
            <Button variant="ghost" className="h-11 gap-2 px-3 text-[0.95rem]" disabled={!!busy} onClick={() => act("open")}>
              <RotateCcw className="size-4" aria-hidden /> {t("rv_reopen")}
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

export default function ReviewPage() {
  const t = useT();
  const [token, setToken] = useState("");
  const [draft, setDraft] = useState("");
  const [filter, setFilter] = useState<Filter>("open");
  const [data, setData] = useState<ReviewList | null>(null);
  const [rules, setRules] = useState<Record<string, PackRule>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (tok: string, f: Filter) => {
    if (!tok) return;
    setBusy(true);
    setErr(null);
    try {
      setData(await api.review(tok, f === "all" ? undefined : f));
    } catch (e) {
      setData(null);
      setErr(e instanceof ApiError ? e.detail : t("error_generic"));
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Remembered for this tab only (sessionStorage), never in the URL.
    const saved = sessionStorage.getItem(TOKEN_KEY) ?? "";
    if (saved) {
      // Browser-only storage: read after mount so the server render and hydration match.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setToken(saved);
      load(saved, "open");
    }
    api
      .packRules()
      .then((rs) => setRules(Object.fromEntries(rs.map((r) => [r.id, r]))))
      .catch(() => {});
  }, [load]);

  async function update(id: string, status: ReviewStatus, note: string) {
    try {
      await api.reviewUpdate(token, id, status, note);
      await load(token, filter);
    } catch (e) {
      setErr(e instanceof ApiError ? e.detail : t("error_generic"));
    }
  }

  const maxFlag = Math.max(1, ...(data?.flag_stats.map((s) => s.false_positive + s.missed_scam) ?? [1]));

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 pb-16 pt-4 sm:px-8 sm:pt-8">
      <div>
        <h1 className="font-display text-[2.4rem] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-[3.4rem]">{t("rv_title")}</h1>
        <p className="mt-1 max-w-3xl text-muted-foreground">{t("rv_sub")}</p>
      </div>

      {!token ? (
        <form
          className="flex max-w-xl flex-wrap items-end gap-3 rounded-[1.5rem] bg-card p-5"
          onSubmit={(e) => {
            e.preventDefault();
            const tok = draft.trim();
            if (!tok) return;
            sessionStorage.setItem(TOKEN_KEY, tok);
            setToken(tok);
            load(tok, filter);
          }}
        >
          <label className="min-w-56 flex-1 space-y-1 text-sm">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <KeyRound className="size-4" aria-hidden /> {t("rv_token")}
            </span>
            <Input type="password" autoComplete="off" value={draft} onChange={(e) => setDraft(e.target.value)} className="h-11 text-base" />
          </label>
          <Button type="submit" className="h-11 px-5 text-base">
            {t("rv_open_btn")}
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1" role="tablist">
            {FILTERS.map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                onClick={() => {
                  setFilter(f);
                  load(token, f);
                }}
                className={cn(
                  "h-10 rounded-lg px-3 text-[0.95rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                  filter === f && "bg-secondary text-secondary-foreground",
                )}
              >
                {t(`rv_${f}` as StringKey)}
                {data && f !== "all" && <span className="ml-1.5 tabular-nums">{data.summary[f]}</span>}
              </button>
            ))}
          </div>
          {busy && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
          <Button
            variant="ghost"
            className="ml-auto h-10 px-3 text-[0.95rem]"
            onClick={() => {
              sessionStorage.removeItem(TOKEN_KEY);
              setToken("");
              setDraft("");
              setData(null);
            }}
          >
            {t("rv_forget")}
          </Button>
        </div>
      )}

      {err && (
        <p className="rounded-2xl bg-v-scam-bg px-4 py-3 text-v-scam-fg" role="alert">
          {err}
        </p>
      )}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat icon={CircleDot} label={t("rv_open")} value={data.summary.open} tone="text-primary" />
            <Stat icon={CheckCircle2} label={t("rv_accepted")} value={data.summary.accepted} />
            <Stat icon={ShieldQuestion} label={t("rv_said_safe")} value={data.summary.false_positive} tone="text-v-warn-arc" />
            <Stat icon={ShieldAlert} label={t("rv_said_scam")} value={data.summary.missed_scam} tone="text-v-scam-arc" />
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <section className="h-fit rounded-[1.5rem] bg-card p-5">
              <h2 className="font-display text-[1.35rem] font-extrabold tracking-[-0.02em]">{t("rv_flags_title")}</h2>
              <p className="mt-1 mb-4 text-sm text-muted-foreground">{t("rv_flags_help")}</p>
              {data.flag_stats.length ? (
                <ul className="space-y-3">
                  {data.flag_stats.map((s) => {
                    const rule = rules[s.flag];
                    return (
                      <li key={s.flag} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="truncate font-mono">{s.flag}</span>
                          <span className="shrink-0 text-muted-foreground tabular-nums">
                            {rule && rule.weight > 0 && <>{t("rv_col_weight")} {rule.weight.toFixed(2)} · </>}
                            {s.accepted > 0 && <span className="font-semibold text-primary">{s.accepted}✓ · </span>}
                            {s.false_positive + s.missed_scam}
                          </span>
                        </div>
                        <span className="flex h-5 overflow-hidden rounded-full bg-track" aria-hidden>
                          <span className="h-full bg-v-warn-arc" style={{ width: `${(s.false_positive / maxFlag) * 100}%` }} />
                          <span className="h-full bg-v-scam-arc" style={{ width: `${(s.missed_scam / maxFlag) * 100}%` }} />
                        </span>
                        <span className="sr-only">
                          {t("rv_said_safe")}: {s.false_positive}. {t("rv_said_scam")}: {s.missed_scam}.
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-muted-foreground">{t("rv_empty")}</p>
              )}
              <p className="mt-4 flex flex-wrap gap-4 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="size-3 rounded-sm bg-v-warn-arc" aria-hidden /> {t("rv_said_safe")}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-3 rounded-sm bg-v-scam-arc" aria-hidden /> {t("rv_said_scam")}
                </span>
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="font-display text-[1.35rem] font-extrabold tracking-[-0.02em]">
                {t("rv_items")} · {t(`rv_${filter}` as StringKey)}
              </h2>
              {data.items.length ? (
                <ul className="space-y-3">
                  {data.items.map((it) => (
                    <CaseCard
                      key={it.id + it.status}
                      item={it}
                      rules={rules}
                      currentPack={data.current_pack_version}
                      onUpdate={update}
                    />
                  ))}
                </ul>
              ) : (
                <p className="rounded-[1.5rem] bg-card p-5 text-muted-foreground">{t("rv_empty")}</p>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
