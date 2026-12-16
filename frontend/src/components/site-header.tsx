"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Languages, Moon, ShieldCheck, Sun } from "lucide-react";
import { setLang, setTheme, useLang, useT, useTheme } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Scam Shield";

const LINKS = [
  { href: "/", key: "nav_check" },
  { href: "/live", key: "nav_live" },
  { href: "/privacy", key: "nav_privacy" },
] as const;

export function SiteHeader() {
  const t = useT();
  const lang = useLang();
  const theme = useTheme();
  const path = usePathname();

  return (
    <header className="sticky top-0 z-30 bg-background">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:gap-x-8 sm:px-8 sm:py-4">
        <Link href="/" className="font-display flex shrink-0 items-center gap-2 text-[1.3rem] font-extrabold tracking-[-0.02em] text-foreground">
          <span className="grid size-8 place-items-center rounded-full bg-brand text-brand-ink" aria-hidden>
            <ShieldCheck className="size-[1.05rem]" strokeWidth={2.5} />
          </span>
          <span className="whitespace-nowrap">{APP_NAME}</span>
        </Link>

        <nav className="order-last flex w-full items-center gap-1 sm:order-none sm:w-auto" aria-label="Main">
          {LINKS.map((l) => {
            const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "press flex-1 whitespace-nowrap rounded-full px-3 py-2 text-center text-[0.9rem] font-medium sm:flex-none sm:px-4",
                  active ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary",
                )}
              >
                {t(l.key)}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            className="press flex h-10 items-center gap-1.5 rounded-full border-2 border-foreground px-3 text-[0.9rem] font-semibold hover:bg-brand hover:text-brand-ink"
            onClick={() => setLang(lang === "en" ? "hi" : "en")}
            lang={lang === "en" ? "hi" : "en"}
          >
            <Languages className="size-4 max-sm:hidden" aria-hidden />
            <span className="hidden sm:inline">{t("lang_switch")}</span>
            <span className="sm:hidden">{lang === "en" ? "हिंदी" : "English"}</span>
          </button>
          <button
            type="button"
            className="press grid size-10 place-items-center rounded-full hover:bg-secondary"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label={theme === "dark" ? t("theme_light") : t("theme_dark")}
            title={theme === "dark" ? t("theme_light") : t("theme_dark")}
          >
            {theme === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}
          </button>
        </div>
      </div>
    </header>
  );
}
