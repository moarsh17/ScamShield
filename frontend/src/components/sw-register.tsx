"use client";

import { useEffect } from "react";

/** Registers public/sw.js, which only handles the Android share target (see that file). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Not fatal: sharing falls back to /share-target on the server (text only).
    });
  }, []);
  return null;
}
