"use client";

import { Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/components/site-header";
import { useT } from "@/lib/prefs";
import { cn } from "@/lib/utils";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISS_KEY = "install_hint_dismissed";

/**
 * "Check in one tap": once installed, the app appears in Android's share sheet (manifest
 * share_target). Shown only when the browser offers installation (Chrome / Edge on Android or desktop).
 */
export function InstallHint({ className }: { className?: string }) {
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
    <aside className={cn("m-pop rounded-[1.5rem] bg-brand p-5 text-center text-brand-ink", className)}>
      <div className="flex flex-col items-center gap-2">
        <Share2 className="size-5 shrink-0" aria-hidden />
        <div className="min-w-0">
          <p className="font-display text-[1.45rem] font-extrabold leading-tight tracking-[-0.02em]">{t("install_title")}</p>
          <p className="mt-1 text-[0.95rem] leading-relaxed">{t("install_body", { app: APP_NAME })}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          className="press h-11 rounded-full bg-brand-ink px-5 text-[0.95rem] font-bold text-white hover:opacity-90"
          onClick={async () => {
            await evt.prompt();
            await evt.userChoice.catch(() => null);
            setEvt(null);
          }}
        >
          {t("install_btn")}
        </button>
        <button
          type="button"
          className="press h-11 rounded-full px-4 text-[0.95rem] font-medium hover:bg-white/40"
          onClick={() => {
            localStorage.setItem(DISMISS_KEY, "1");
            setEvt(null);
          }}
        >
          {t("install_dismiss")}
        </button>
      </div>
    </aside>
  );
}
