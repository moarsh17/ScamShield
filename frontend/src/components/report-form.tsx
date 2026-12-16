"use client";

import { CheckCircle2, Info, PhoneCall } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Channel, ReportResponse, ScamTypeId, TargetType } from "@/lib/api";
import { ApiError, api } from "@/lib/api";
import { useLang, useT } from "@/lib/prefs";
import type { StringKey } from "@/lib/strings";

export type ReportPrefill = {
  targets: { type: TargetType; value: string }[];
  scam_type: ScamTypeId;
  flags: string[];
  channel: Channel;
};

const SCAM_TYPES: { id: ScamTypeId; en: string; hi: string }[] = [
  { id: "fake_kyc", en: "Fake KYC / account block", hi: "नकली KYC / खाता बंद" },
  { id: "bill_disconnection", en: "Electricity/bill cut threat", hi: "बिजली/बिल काटने की धमकी" },
  { id: "refund_scan", en: "Fake refund: scanning takes money", hi: "नकली रिफंड: स्कैन करने से पैसे कटते हैं" },
  { id: "prize_lottery", en: "Fake prize / lottery", hi: "नकली इनाम / लॉटरी" },
  { id: "mistaken_credit", en: "“Sent by mistake, please return”", hi: "“गलती से भेजे, वापस करो”" },
  { id: "otp_remote_access", en: "Asks for OTP/PIN or a screen-sharing app", hi: "OTP/PIN या स्क्रीन-शेयर ऐप माँगना" },
  { id: "impersonation", en: "Pretending to be a bank, company or government", hi: "बैंक, कंपनी या सरकार बनकर धोखा" },
  { id: "family_impersonation", en: "Pretending to be family or a friend", hi: "रिश्तेदार या दोस्त बनकर धोखा" },
];

const TYPES: TargetType[] = ["upi_id", "phone", "sender_header", "url"];

export function ReportForm({ prefill, onDone }: { prefill: ReportPrefill; onDone?: () => void }) {
  const t = useT();
  const lang = useLang();
  const id = useId();
  const first = prefill.targets[0];
  const [targetType, setTargetType] = useState<TargetType>(first?.type ?? "upi_id");
  const [value, setValue] = useState(first?.value ?? "");
  const [scamType, setScamType] = useState<ScamTypeId>(
    prefill.scam_type === "none" ? "impersonation" : prefill.scam_type,
  );
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<ReportResponse | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setRes(
        await api.report({
          target_type: targetType,
          target_value: value.trim(),
          scam_type: scamType,
          flags: prefill.flags.slice(0, 40),
          channel: prefill.channel,
          consent,
        }),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : t("error_generic"));
    } finally {
      setBusy(false);
    }
  }

  if (res) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-v-low-fg" aria-hidden />
          <div>
            <p className="font-semibold">
              {res.counted ? t("report_thanks") : t("report_not_counted")}
              {!res.counted && res.reason && <> {t(`reason_${res.reason}` as StringKey)}</>}
            </p>
            <p className="mt-1 text-muted-foreground">
              {t("report_status_now", {
                s: t(`status_${res.target.status}` as StringKey, { n: res.target.reports }),
                n: res.target.reports,
              })}
            </p>
            {res.target.status !== "community" && res.target.status !== "confirmed" && (
              <p className="mt-1 text-sm text-muted-foreground">{t("report_masked_note")}</p>
            )}
          </div>
        </div>
        <p className="flex items-start gap-2 rounded-2xl bg-accent p-3 text-accent-foreground">
          <PhoneCall className="mt-1 size-4 shrink-0" aria-hidden /> {t("report_call_1930")}
        </p>
        {onDone && (
          <Button className="h-11 w-full text-base" onClick={onDone}>
            {t("close")}
          </Button>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-1 font-medium">{t("report_what")}</legend>
        {prefill.targets.length > 1 && (
          <div className="flex flex-col gap-2">
            {prefill.targets.map((x) => (
              <label key={x.type + x.value} className="flex cursor-pointer items-center gap-2 rounded-2xl border-2 p-3 has-checked:border-foreground has-checked:bg-accent has-checked:text-accent-foreground">
                <input
                  type="radio"
                  name={`${id}-target`}
                  checked={targetType === x.type && value === x.value}
                  onChange={() => {
                    setTargetType(x.type);
                    setValue(x.value);
                  }}
                  className="accent-primary"
                />
                <span className="text-sm text-muted-foreground">{t(`tt_${x.type}` as StringKey)}</span>
                <span className="font-mono text-sm break-all">{x.value}</span>
              </label>
            ))}
          </div>
        )}
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <select
            aria-label={t("report_what")}
            value={targetType}
            onChange={(e) => setTargetType(e.target.value as TargetType)}
            className="h-11 rounded-xl border-2 border-input bg-card px-3 text-[0.95rem]"
          >
            {TYPES.map((x) => (
              <option key={x} value={x}>
                {t(`tt_${x}` as StringKey)}
              </option>
            ))}
          </select>
          <Input
            aria-label={t("report_value")}
            placeholder={t("report_value")}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="h-11 font-mono text-[0.95rem]"
            required
          />
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor={`${id}-type`} className="text-[0.95rem]">
          {t("report_type")}
        </Label>
        <select
          id={`${id}-type`}
          value={scamType}
          onChange={(e) => setScamType(e.target.value as ScamTypeId)}
          className="h-11 w-full rounded-xl border-2 border-input bg-card px-3 text-[0.95rem]"
        >
          {SCAM_TYPES.map((s) => (
            <option key={s.id} value={s.id}>
              {lang === "hi" ? s.hi : s.en}
            </option>
          ))}
        </select>
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-3">
        <Checkbox checked={consent} onCheckedChange={(c) => setConsent(c === true)} className="mt-1" />
        <span className="text-sm leading-relaxed">
          {t("report_consent")}{" "}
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

      <Button type="submit" className="h-12 w-full text-base" disabled={!consent || busy || !value.trim()}>
        {busy ? t("report_sending") : t("report_send")}
      </Button>
    </form>
  );
}
