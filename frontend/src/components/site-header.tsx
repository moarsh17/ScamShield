"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Languages, Moon, ShieldCheck, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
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
    <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 sm:gap-x-6 sm:h-16 sm:flex-nowrap sm:px-5 sm:py-0">
        <Link href="/" className="flex shrink-0 items-center gap-2 font-semibold text-foreground">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
            <ShieldCheck className="size-5" aria-hidden />
          </span>
          <span className="whitespace-nowrap text-base sm:text-lg">{APP_NAME}</span>
        </Link>

        <nav className="order-last -mx-1 flex w-full items-center gap-1 sm:order-none sm:mx-0 sm:w-auto" aria-label="Main">
          {LINKS.map((l) => {
            const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex-1 whitespace-nowrap rounded-lg px-2 py-2 text-center text-[0.95rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:flex-none sm:px-3",
                  active && "bg-secondary text-secondary-foreground",
                )}
              >
                {t(l.key)}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="outline"
            className="h-10 gap-2 px-3 text-[0.95rem]"
            onClick={() => setLang(lang === "en" ? "hi" : "en")}
            lang={lang === "en" ? "hi" : "en"}
          >
            <Languages className="size-4 max-[359px]:hidden" aria-hidden />
            <span className="hidden sm:inline">{t("lang_switch")}</span>
            <span className="sm:hidden">{lang === "en" ? "हिंदी" : "English"}</span>
          </Button>
          <Button
            variant="outline"
            size="icon-lg"
            className="size-10"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            aria-label={theme === "dark" ? t("theme_light") : t("theme_dark")}
            title={theme === "dark" ? t("theme_light") : t("theme_dark")}
          >
            {theme === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}
          </Button>
        </div>
      </div>
    </header>
  );
}
