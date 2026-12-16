"use client";

import { CheckCircle2, Info, PhoneCall } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { CheckResult, FeedbackKind, InputKind } from "@/lib/api";
import { ApiError, FEEDBACK_REASONS, api } from "@/lib/api";
import { useT } from "@/lib/prefs";
import type { StringKey } from "@/lib/strings";
import { cn } from "@/lib/utils";

export type FeedbackContext = { r: CheckResult; inputKind: InputKind; aiScore: number | null };

function FeedbackForm({ ctx, onDone }: { ctx: FeedbackContext; onDone: () => void }) {
  const t = useT();
  const id = useId();
  const { r } = ctx;
  // Warned about something safe -> false positive; called a scam low risk -> missed scam.
  const [kind, setKind] = useState<FeedbackKind>(r.verdict === "low_risk" ? "missed_scam" : "false_positive");
  const [reason, setReason] = useState<string>("");
  // Only business-style IDs can be shared (no phone numbers or links): see the privacy notice.
  const shareable = r.targets.filter((x) => x.type === "upi_id" || x.type === "sender_header");
  const [share, setShare] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"ok" | "dup" | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const target = shareable.find((x) => x.type + x.value === share);
    try {
      const res = await api.feedback({
        check_id: r.check_id,
        kind,
        reason,
        input_kind: ctx.inputKind,
        verdict: r.verdict,
        score: r.score,
        scam_type: r.scam_type.id,
        flags: r.flags.map((f) => f.id).slice(0, 40),
        ai_score: ctx.aiScore,
        pack_version: r.pack_version,
        target_type: target ? (target.type as "upi_id" | "sender_header") : null,
        target_value: target?.value ?? null,
        consent,
      });
      setDone(res.duplicate ? "dup" : "ok");
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : t("error_generic"));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-4">
        <p className="flex items-start gap-3 font-semibold">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-v-low-fg" aria-hidden />
          {done === "ok" ? t("fb_thanks") : t("fb_dup")}
        </p>
        <p className="flex items-start gap-2 rounded-2xl bg-accent p-3 text-accent-foreground">
          <PhoneCall className="mt-1 size-4 shrink-0" aria-hidden /> {t("fb_careful")}
        </p>
        <Button className="h-11 w-full text-base" onClick={onDone}>
          {t("close")}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-1 font-medium">{t("fb_kind")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(["false_positive", "missed_scam"] as const).map((k) => (
            <label
              key={k}
              className="flex cursor-pointer items-center gap-2 rounded-2xl border-2 p-3 text-[0.95rem] has-checked:border-foreground has-checked:bg-accent has-checked:text-accent-foreground"
            >
              <input
                type="radio"
                name={`${id}-kind`}
                checked={kind === k}
                onChange={() => {
                  setKind(k);
                  setReason("");
                }}
                className="accent-primary"
              />
              {t(`fb_${k}` as StringKey)}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="mb-1 font-medium">{t("fb_reason")}</legend>
        <div className="flex flex-col gap-2">
          {FEEDBACK_REASONS[kind].map((x) => (
            <label
              key={x}
              className="flex cursor-pointer items-center gap-2 rounded-2xl border-2 p-3 text-[0.95rem] has-checked:border-foreground has-checked:bg-accent has-checked:text-accent-foreground"
            >
              <input type="radio" name={`${id}-reason`} checked={reason === x} onChange={() => setReason(x)} className="accent-primary" />
              {t(`fbr_${x}` as StringKey)}
            </label>
          ))}
        </div>
      </fieldset>

      {kind === "false_positive" && shareable.length > 0 && (
        <div className="space-y-2">
          {shareable.map((x) => {
            const key = x.type + x.value;
            return (
              <label key={key} className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-3">
                <Checkbox checked={share === key} onCheckedChange={(c) => setShare(c === true ? key : null)} className="mt-1" />
                <span className="text-sm leading-relaxed">
                  {t("fb_share_target")
                    .split("{v}")
                    .map((part, i) => (
                      <span key={i}>
                        {i > 0 && <span className="font-mono font-semibold break-all">{x.value}</span>}
                        {part}
                      </span>
                    ))}
                </span>
              </label>
            );
          })}
        </div>
      )}

      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-3">
        <Checkbox checked={consent} onCheckedChange={(c) => setConsent(c === true)} className="mt-1" />
        <span className="text-sm leading-relaxed">
          {t("fb_consent")}{" "}
          <a href="/privacy" target="_blank" className="font-semibold underline underline-offset-2">
            {t("nav_privacy")}
          </a>
        </span>
      </label>

      {error && (
        <p className="flex items-start gap-2 rounded-2xl bg-v-scam-bg p-3 text-sm text-v-scam-fg" role="alert">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
        </p>
      )}

      <Button type="submit" className={cn("h-12 w-full text-base")} disabled={!consent || !reason || busy}>
        {busy ? t("report_sending") : t("fb_send")}
      </Button>
    </form>
  );
}

export function FeedbackDialog({
  ctx,
  onOpenChange,
}: {
  ctx: FeedbackContext | null;
  onOpenChange: (o: boolean) => void;
}) {
  const t = useT();
  return (
    <Dialog open={ctx !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-[1.6rem] font-extrabold leading-tight tracking-[-0.02em]">{t("fb_title")}</DialogTitle>
          <DialogDescription>{t("fb_sub")}</DialogDescription>
        </DialogHeader>
        {ctx && <FeedbackForm key={ctx.r.check_id} ctx={ctx} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
