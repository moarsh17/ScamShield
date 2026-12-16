"use client";

import { Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/prefs";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISS_KEY = "install_hint_dismissed";

/**
 * "Check in one tap": once installed, the app appears in Android's share sheet (manifest
 * share_target). Shown only when the browser offers installation (Chrome / Edge on Android or desktop).
 */
export function InstallHint() {
  const t = useT();
  const [evt, setEvt] = useState<InstallEvent | null>(null);

  useEffect(() => {
    if (localStorage.getItem(DISMISS_KEY) === "1") return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallEvent);
    };
    const onInstalled = () => setEvt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!evt) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4">
      <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">
          <Share2 className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-semibold">{t("install_title")}</p>
          <p className="text-sm text-muted-foreground">{t("install_body", { app: APP_NAME })}</p>
        </div>
      </div>
      <div className="flex w-full justify-end gap-2 sm:w-auto">
        <Button
          variant="ghost"
          className="h-11 px-3 text-[0.95rem]"
          onClick={() => {
            localStorage.setItem(DISMISS_KEY, "1");
            setEvt(null);
          }}
        >
          {t("install_dismiss")}
        </Button>
        <Button
          className="h-11 px-4 text-[0.95rem]"
          onClick={async () => {
            await evt.prompt();
            await evt.userChoice.catch(() => null);
            setEvt(null);
          }}
        >
          {t("install_btn")}
        </Button>
      </div>
    </div>
  );
}
