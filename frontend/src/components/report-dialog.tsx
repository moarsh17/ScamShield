"use client";

import { ReportForm, type ReportPrefill } from "@/components/report-form";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/lib/prefs";

export function ReportDialog({
  open,
  onOpenChange,
  prefill,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  prefill: ReportPrefill | null;
}) {
  const t = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-[1.6rem] font-extrabold leading-tight tracking-[-0.02em]">{t("report_title")}</DialogTitle>
          <DialogDescription>{t("report_masked_note")}</DialogDescription>
        </DialogHeader>
        {prefill && <ReportForm key={JSON.stringify(prefill)} prefill={prefill} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
