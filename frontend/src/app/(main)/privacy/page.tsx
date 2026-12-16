"use client";

import { Lock, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api";
import { useT } from "@/lib/prefs";
import type { StringKey } from "@/lib/strings";

const ROWS: [StringKey, StringKey, StringKey, StringKey][] = [
  ["pv_check", "pv_check_store", "pv_check_why", "pv_check_long"],
  ["pv_report", "pv_report_store", "pv_report_why", "pv_report_long"],
  ["pv_net", "pv_net_store", "pv_net_why", "pv_net_long"],
  ["pv_feedback", "pv_feedback_store", "pv_feedback_why", "pv_report_long"],
];

export default function PrivacyPage() {
  const t = useT();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function del() {
    setBusy(true);
    try {
      const r = await api.deleteMe();
      setMsg({ ok: true, text: t("delete_done", { n: r.deleted_reports, f: r.deleted_feedback ?? 0 }) });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.detail : t("error_generic") });
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 pb-16 pt-4 sm:px-8 sm:pt-8">
      <div>
        <h1 className="flex items-center gap-3 font-display text-[2.4rem] font-extrabold leading-[1.02] tracking-[-0.022em] sm:text-[3.4rem]">
          <Lock className="size-9 shrink-0 rounded-full bg-brand p-1.5 text-brand-ink" aria-hidden /> {t("privacy_title")}
        </h1>
        <p className="mt-2 text-lg text-muted-foreground">{t("privacy_sub")}</p>
      </div>

      <div className="overflow-x-auto rounded-[1.5rem] bg-card">
        <table className="w-full text-left text-[0.95rem]">
          <thead className="bg-secondary text-muted-foreground">
            <tr>
              {(["pv_when", "pv_store", "pv_why", "pv_how_long"] as StringKey[]).map((k) => (
                <th key={k} className="px-4 py-3 font-semibold">
                  {t(k)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r, i) => (
              <tr key={i} className="border-t align-top">
                {r.map((k) => (
                  <td key={k} className="px-4 py-3">
                    {t(k)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="space-y-2">
        <h2 className="font-display text-[1.35rem] font-extrabold tracking-[-0.02em]">{t("pv_never")}</h2>
        <p>{t("pv_never_list")}</p>
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-[1.35rem] font-extrabold tracking-[-0.02em]">{t("pv_others")}</h2>
        <p>{t("pv_gemini")}</p>
        <p>{t("pv_ai")}</p>
        <p>{t("pv_voice")}</p>
        <p>{t("pv_permissions")}</p>
      </section>

      <section className="space-y-3 rounded-[1.5rem] border-2 border-v-scam-arc/40 bg-card p-5">
        <h2 className="flex items-center gap-2 font-display text-[1.35rem] font-extrabold tracking-[-0.02em]">
          <Trash2 className="size-5" aria-hidden /> {t("delete_title")}
        </h2>
        <p className="text-muted-foreground">{t("delete_body")}</p>
        {!confirming ? (
          <Button variant="outline" className="h-11 px-4 text-base" onClick={() => setConfirming(true)}>
            {t("delete_btn")}
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button className="h-11 bg-destructive px-4 text-base text-primary-foreground hover:bg-destructive/90" disabled={busy} onClick={del}>
              {t("delete_confirm")}
            </Button>
            <Button variant="ghost" className="h-11 px-4 text-base" onClick={() => setConfirming(false)}>
              {t("close")}
            </Button>
          </div>
        )}
        {msg && (
          <p className={msg.ok ? "text-primary" : "text-v-scam-fg"} role="status">
            {msg.text}
          </p>
        )}
      </section>
    </div>
  );
}
