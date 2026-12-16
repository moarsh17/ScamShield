"use client";

// Language (en/hi) and theme (light/dark) preferences, stored in localStorage.
// An inline script in the root layout applies both to <html> before the first paint,
// so there is no flash; React reads them back through useSyncExternalStore.

import { useSyncExternalStore } from "react";
import { STRINGS, type StringKey } from "./strings";

export type Lang = "en" | "hi";
export type Theme = "light" | "dark";

const LANG_KEY = "lang";
const THEME_KEY = "theme";
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function emit() {
  listeners.forEach((l) => l());
}

/** Runs before paint (see layout.tsx). Keep it tiny and dependency-free. */
export const PREFS_SCRIPT = `(function(){try{var d=document.documentElement;var t=localStorage.getItem("${THEME_KEY}");if(!t){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}d.classList.toggle("dark",t==="dark");d.style.colorScheme=t;var l=localStorage.getItem("${LANG_KEY}")==="hi"?"hi":"en";d.lang=l;d.dataset.lang=l}catch(e){}})()`;

function readLang(): Lang {
  return document.documentElement.dataset.lang === "hi" ? "hi" : "en";
}

function readTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, readLang, () => "en");
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, readTheme, () => "light");
}

export function setLang(l: Lang) {
  localStorage.setItem(LANG_KEY, l);
  const d = document.documentElement;
  d.lang = l;
  d.dataset.lang = l;
  emit();
}

export function setTheme(t: Theme) {
  localStorage.setItem(THEME_KEY, t);
  const d = document.documentElement;
  d.classList.toggle("dark", t === "dark");
  d.style.colorScheme = t;
  emit();
}

const READ_KEY = "read_aloud";

/** Read every new result aloud (for people who can't read the screen). Off by default. */
export function useReadAloud(): boolean {
  return useSyncExternalStore(subscribe, () => localStorage.getItem(READ_KEY) === "1", () => false);
}

export function setReadAloud(on: boolean) {
  localStorage.setItem(READ_KEY, on ? "1" : "0");
  emit();
}

/** A UI string in a given language (outside React, e.g. to build text to read aloud). */
export function translate(lang: Lang, key: StringKey, vars?: Record<string, string | number>) {
  let s: string = STRINGS[key][lang] ?? STRINGS[key].en;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

/** t("key") in the current language; {name} placeholders are filled from vars. */
export function useT() {
  const lang = useLang();
  return (key: StringKey, vars?: Record<string, string | number>) => translate(lang, key, vars);
}

/** Pick the right half of an API Bilingual object. */
export function useBi() {
  const lang = useLang();
  return (b: { en: string; hi: string } | null | undefined) => (b ? (lang === "hi" ? b.hi || b.en : b.en) : "");
}
