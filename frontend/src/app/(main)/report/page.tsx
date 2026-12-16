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
    <div className="mx-auto max-w-lg space-y-4 px-5 py-10">
      <h1 className="text-2xl font-bold">{t("report_title")}</h1>
      <p className="text-muted-foreground">{t("report_masked_note")}</p>
      <div className="rounded-2xl border bg-card p-5">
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
