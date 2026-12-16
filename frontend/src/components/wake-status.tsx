"use client";

import { Loader2, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { raw } from "@/lib/api";
import { useT } from "@/lib/prefs";

export type ServerState = "unknown" | "waking" | "ready" | "down";

/**
 * Pings /health on page load. Render's free plan sleeps, so the first request can take ~50 s;
 * we say so honestly instead of showing a spinner with no explanation.
 */
export function useServerState(): ServerState {
  const [s, setS] = useState<ServerState>("unknown");
  useEffect(() => {
    let alive = true;
    let slow: number | undefined;
    async function ping(attempt: number) {
      slow = window.setTimeout(() => alive && setS((x) => (x === "ready" ? x : "waking")), 1500);
      const r = await raw.health();
      window.clearTimeout(slow);
      if (!alive) return;
      if (r.ok) setS("ready");
      else if (attempt < 6) {
        setS("waking");
        window.setTimeout(() => ping(attempt + 1), 5000);
      } else setS("down");
    }
    ping(0);
    return () => {
      alive = false;
      window.clearTimeout(slow);
    };
  }, []);
  return s;
}

/**
 * Placeholder for the browser-side preliminary score (scope spec: "explained later").
 * Returns null today. When built, it will score the input locally from a cached /pack
 * and the UI will label it "Preliminary" until the server's answer arrives.
 */
export function usePreScore(_input: string): { score: number; flags: string[] } | null {
  void _input;
  return null;
}

export function WakeBanner({ state }: { state: ServerState }) {
  const t = useT();
  if (state === "waking")
    return (
      <p className="flex items-center gap-2 rounded-xl bg-v-warn-bg px-4 py-2.5 text-[0.95rem] text-v-warn-fg" role="status">
        <Loader2 className="size-4 animate-spin" aria-hidden /> {t("waking")}
      </p>
    );
  if (state === "down")
    return (
      <p className="flex items-center gap-2 rounded-xl bg-v-scam-bg px-4 py-2.5 text-[0.95rem] text-v-scam-fg" role="alert">
        <WifiOff className="size-4" aria-hidden /> {t("server_down")}
      </p>
    );
  return null;
}
