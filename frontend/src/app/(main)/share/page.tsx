"use client";

// Landing page for "one tap" checks:
//  - Android share sheet → public/sw.js keeps the shared text/screenshots in Cache Storage → /share?shared=1
//  - Browser extension or the server fallback → /share#text=... (a #fragment never reaches a server log)
// The shared content is read once, removed from the URL and cache, and checked straight away.

import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CheckApp, type SharedInput } from "@/components/check-app";
import { type Lang, translate, useLang, useT } from "@/lib/prefs";


const SHARE_CACHE = "share-target-v1";

/** Title + text + url from a share, without repeats (many apps put the link in both). */
export function joinShared(title: string, text: string, url: string) {
  const out: string[] = [];
  for (const raw of [title, text, url]) {
    const p = raw.trim();
    if (p && !out.some((o) => o.includes(p))) out.push(p);
  }
  return out.join("\n").slice(0, 5000);
}

async function readCachedShare(): Promise<SharedInput> {
  if (!("caches" in window)) return {};
  const cache = await caches.open(SHARE_CACHE);
  const meta = await cache.match("/shared/meta");
  if (!meta) return {};
  const m = (await meta.json()) as { title?: string; text?: string; url?: string; files?: number };
  const files: SharedInput["files"] = [];
  for (let i = 0; i < (m.files ?? 0); i++) {
    const res = await cache.match(`/shared/file-${i}`);
    if (res) files.push({ file: await res.blob(), name: decodeURIComponent(res.headers.get("x-file-name") || `shared-${i}.png`) });
  }
  for (const key of await cache.keys()) await cache.delete(key);
  return { text: joinShared(m.title ?? "", m.text ?? "", m.url ?? ""), files };
}

/** Reads the shared input once and removes it from the URL. */
async function takeShared(lang: Lang): Promise<SharedInput> {
  const q = new URLSearchParams(window.location.search);
  const h = new URLSearchParams(window.location.hash.slice(1));
  let input: SharedInput = {};
  if (q.get("shared") === "1") input = await readCachedShare().catch(() => ({}));
  if (!input.text && !input.files?.length) {
    input = { text: joinShared(h.get("title") ?? "", h.get("text") ?? "", h.get("url") ?? "") };
  }
  const dropped = h.get("files_dropped") === "1" || q.get("shared") === "0";
  // Take the message out of the address bar and history.
  window.history.replaceState(null, "", "/share");
  return { ...input, autoRun: true, notice: dropped ? translate(lang, "share_files_dropped") : undefined };
}

export default function SharePage() {
  const t = useT();
  const lang = useLang();
  const [shared, setShared] = useState<SharedInput | null>(null);
  // The read clears the URL, so it must happen exactly once. React Strict Mode (next dev) runs effects
  // twice: the ref survives that, so the second run reuses the first read instead of an empty URL.
  const taken = useRef<Promise<SharedInput> | null>(null);

  useEffect(() => {
    let alive = true;
    taken.current ??= takeShared(lang);
    taken.current.then((input) => {
      if (alive) setShared(input);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!shared) {
    return (
      <p className="mx-auto flex max-w-3xl items-center justify-center gap-2 px-5 pt-16 text-lg text-muted-foreground" role="status">
        <Loader2 className="size-5 animate-spin" aria-hidden /> {t("share_loading")}
      </p>
    );
  }
  return <CheckApp initial={shared} />;
}
