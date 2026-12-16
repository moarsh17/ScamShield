"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ReportForm } from "@/components/report-form";
import type { ScamTypeId, TargetType } from "@/lib/api";
import { useT } from "@/lib/prefs";

// Direct-link version of the report modal: /report?type=upi_id&value=x@ybl&scam_type=refund_scan
function ReportPage() {
  const t = useT();
  const q = useSearchParams();
  const type = (q.get("type") as TargetType) || "upi_id";
  const value = q.get("value") || "";
  return (
    <div className="mx-auto max-w-lg space-y-4 px-4 pb-16 pt-4 sm:px-8 sm:pt-8">
      <h1 className="font-display text-[2.4rem] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-[3.4rem]">{t("report_title")}</h1>
      <p className="text-muted-foreground">{t("report_masked_note")}</p>
      <div className="rounded-[1.5rem] bg-card p-5">
        <ReportForm
          prefill={{
            targets: value ? [{ type, value }] : [],
            scam_type: (q.get("scam_type") as ScamTypeId) || "impersonation",
            flags: [],
            channel: "other",
          }}
        />
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <ReportPage />
    </Suspense>
  );
}
