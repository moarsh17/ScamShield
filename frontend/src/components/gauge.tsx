"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { Flag } from "@/lib/api";
import { scoreSteps } from "@/lib/api";
import { cn } from "@/lib/utils";

// Segmented semicircle: one segment per real flag. Each segment ends at the running score
// 100 × (1 − Π(1 − w)) after that flag. Nothing moves unless a flag caused it.

const CX = 100;
const CY = 100;
const R = 80;

function point(f: number) {
  const a = Math.PI * (1 - f);
  return [CX + R * Math.cos(a), CY - R * Math.sin(a)] as const;
}

function arc(f0: number, f1: number) {
  const [x0, y0] = point(f0);
  const [x1, y1] = point(f1);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

export function bandColor(score: number) {
  if (score >= 70) return "var(--v-scam-arc)";
  if (score >= 40) return "var(--v-warn-arc)";
  return "var(--v-low-arc)";
}

function subscribeMotion(cb: () => void) {
  const m = window.matchMedia("(prefers-reduced-motion: reduce)");
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}

/** How many flags are revealed so far; steps one flag at a time (instant with reduced motion). */
export function useReveal(count: number, key: string, stepMs = 450) {
  const reduce = useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
  const [st, setSt] = useState({ key, n: 0 });
  useEffect(() => {
    if (reduce || count === 0) return;
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setSt({ key, n: i });
      if (i >= count) window.clearInterval(id);
    }, stepMs);
    return () => window.clearInterval(id);
  }, [count, key, stepMs, reduce]);
  if (reduce || count === 0) return count;
  return st.key === key ? st.n : 0;
}

export function Gauge({
  flags,
  finalScore,
  shown,
  label,
  className,
}: {
  flags: Flag[];
  finalScore: number;
  shown: number;
  label: string;
  className?: string;
}) {
  const steps = scoreSteps(flags);
  const done = shown >= steps.length;
  const current = done ? finalScore : (steps[shown - 1]?.running ?? 0);
  const capped = done && steps.length > 0 && finalScore < steps[steps.length - 1].running;
  const gap = 0.006;

  return (
    <div className={cn("relative mx-auto w-full max-w-[320px]", className)}>
      <svg viewBox="0 0 200 116" className="w-full" role="img" aria-label={`${label}: ${finalScore} / 100`}>
        <path d={arc(0, 1)} fill="none" stroke="var(--gauge-track)" strokeWidth={18} strokeLinecap="round" />
        {steps.slice(0, shown).map((s, i) => {
          const from = i === 0 ? 0 : steps[i - 1].running / 100;
          const to = (capped && i === steps.length - 1 ? finalScore : s.running) / 100;
          if (to <= from) return null;
          return (
            <path
              key={s.flag.id}
              d={arc(from + (i === 0 ? 0 : gap), Math.max(to - gap, from + gap))}
              fill="none"
              stroke={bandColor(s.running)}
              strokeOpacity={0.7 + (0.3 * (i + 1)) / steps.length}
              strokeWidth={18}
              strokeLinecap={i === 0 ? "round" : "butt"}
            />
          );
        })}
        {[40, 70].map((m) => {
          const a = Math.PI * (1 - m / 100);
          const x0 = CX + (R - 14) * Math.cos(a);
          const y0 = CY - (R - 14) * Math.sin(a);
          const x1 = CX + (R + 14) * Math.cos(a);
          const y1 = CY - (R + 14) * Math.sin(a);
          return (
            <g key={m}>
              <line x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--muted-foreground)" strokeWidth={1.5} strokeDasharray="2 2" />
              <text
                x={CX + (R + 22) * Math.cos(a)}
                y={CY - (R + 22) * Math.sin(a) + 3}
                textAnchor="middle"
                fontSize={9}
                fill="var(--muted-foreground)"
              >
                {m}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-x-0 bottom-1 flex flex-col items-center">
        <span className="text-5xl font-bold tabular-nums leading-none" style={{ color: bandColor(current) }}>
          {current}
        </span>
        <span className="mt-1 text-sm text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}
