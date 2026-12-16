"use client";

// Voice in and out with the browser's built-in Web Speech API. No API key, no server.
// - Speaking into the mic (SpeechRecognition): in Chrome the audio goes to Google's speech
//   service to become text. Firefox has no SpeechRecognition, so the mic button is hidden there.
// - Reading aloud (speechSynthesis): runs on the device with its installed voices.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Lang } from "./prefs";

// ---------------------------------------------------------------- speech -> text

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noop = () => () => {};

/** True only in the browser, after hydration (the server render always says false). */
function useClientValue<T>(read: () => T, server: T): T {
  return useSyncExternalStore(noop, read, () => server);
}

export const SPEECH_LANG: Record<Lang, string> = { en: "en-IN", hi: "hi-IN" };

export type DictationError = "not-allowed" | "no-speech" | "network" | "other";

/**
 * Dictation into a text box. `onFinal` gets each finished phrase; `interim` is the phrase
 * still being heard (shown live so the user sees it working).
 */
export function useDictation(lang: Lang, onFinal: (text: string) => void) {
  const supported = useClientValue(() => recognitionCtor() !== null, false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<DictationError | null>(null);
  const rec = useRef<Recognition | null>(null);
  const finalRef = useRef(onFinal);
  useEffect(() => {
    finalRef.current = onFinal;
  });

  const stop = useCallback(() => {
    rec.current?.stop();
  }, []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    rec.current?.abort();
    const r = new Ctor();
    r.lang = SPEECH_LANG[lang];
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let live = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalRef.current(res[0].transcript.trim());
        else live += res[0].transcript;
      }
      setInterim(live);
    };
    r.onerror = (e) => {
      setError(e.error === "not-allowed" || e.error === "service-not-allowed" ? "not-allowed" : e.error === "no-speech" ? "no-speech" : e.error === "network" ? "network" : e.error === "aborted" ? null : "other");
    };
    r.onend = () => {
      setListening(false);
      setInterim("");
    };
    rec.current = r;
    setError(null);
    setInterim("");
    try {
      r.start();
      setListening(true);
    } catch {
      setError("other");
    }
  }, [lang]);

  useEffect(() => () => rec.current?.abort(), []);

  return { supported, listening, interim, error, start, stop };
}

// ---------------------------------------------------------------- text -> speech

function synth(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

export function useTtsSupported() {
  return useClientValue(() => synth() !== null, false);
}

function pickVoice(lang: Lang): SpeechSynthesisVoice | null {
  const s = synth();
  if (!s) return null;
  const voices = s.getVoices();
  const want = SPEECH_LANG[lang].toLowerCase();
  const base = lang;
  return (
    voices.find((v) => v.lang.toLowerCase().replace("_", "-") === want) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(base)) ??
    null
  );
}

/** Voices load late in Chrome: re-render when they arrive. */
function subscribeVoices(cb: () => void) {
  const s = synth();
  if (!s) return () => {};
  s.addEventListener("voiceschanged", cb);
  return () => s.removeEventListener("voiceschanged", cb);
}

/** Does this device have a voice for the language? (Many desktops have no Hindi voice.) */
export function useHasVoice(lang: Lang): boolean {
  return useSyncExternalStore(
    subscribeVoices,
    () => {
      const s = synth();
      if (!s) return false;
      // Before the list loads we can't know: assume yes, so the button still shows.
      return s.getVoices().length === 0 || pickVoice(lang) !== null;
    },
    () => false,
  );
}

let speakingSeq = 0;
const speakListeners = new Set<() => void>();
let speakingId: string | null = null;

function setSpeaking(id: string | null) {
  speakingId = id;
  speakListeners.forEach((l) => l());
}

/** Which item (by id) is being read aloud right now, or null. */
export function useSpeakingId(): string | null {
  return useSyncExternalStore(
    (cb) => {
      speakListeners.add(cb);
      return () => speakListeners.delete(cb);
    },
    () => speakingId,
    () => null,
  );
}

/** Read text aloud in `lang`. Splits into sentences: long single utterances stop early on Android. */
export function speak(id: string, text: string, lang: Lang, rate = 0.92) {
  const s = synth();
  if (!s) return;
  s.cancel();
  const seq = ++speakingSeq;
  const voice = pickVoice(lang);
  const parts = text
    .split(/(?<=[.!?।])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return;
  setSpeaking(id);
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p);
    u.lang = SPEECH_LANG[lang];
    if (voice) u.voice = voice;
    u.rate = rate;
    if (i === parts.length - 1) u.onend = () => seq === speakingSeq && setSpeaking(null);
    u.onerror = () => seq === speakingSeq && setSpeaking(null);
    s.speak(u);
  });
}

/** Has the device a voice for `lang` right now? (Outside React; voices may still be loading.) */
export function hasVoiceNow(lang: Lang): boolean {
  const s = synth();
  if (!s) return false;
  return s.getVoices().length === 0 || pickVoice(lang) !== null;
}

/** Read a bilingual text in the user's language; Hindi falls back to English if there is no Hindi voice. */
export function speakBi(id: string, text: { en: string; hi: string }, lang: Lang) {
  if (lang === "hi" && !hasVoiceNow("hi")) speak(id, text.en, "en");
  else speak(id, text[lang], lang);
}

export function stopSpeaking() {
  speakingSeq++;
  synth()?.cancel();
  setSpeaking(null);
}
