import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist_Mono, Mukta } from "next/font/google";
import { InlineScript } from "@/components/inline-script";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PREFS_SCRIPT } from "@/lib/prefs";
import "./globals.css";

// Marigold: Bricolage Grotesque (expressive Latin display + body) paired with Mukta (Devanagari, same open warmth).
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], axes: ["wdth", "opsz"] });
const mukta = Mukta({ variable: "--font-mukta", subsets: ["devanagari", "latin"], weight: ["400", "500", "600", "700", "800"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Scam Shield";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef3f6" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1522" },
  ],
};

export const metadata: Metadata = {
  title: `${APP_NAME} · Check UPI scams before you pay`,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
  description: "Check an SMS, QR code, screenshot or UPI ID for scam signs in under a second. Hindi and English.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${bricolage.variable} ${mukta.variable} ${mono.variable} h-full antialiased`}
    >
      <head>
        <InlineScript html={PREFS_SCRIPT} />
      </head>
      <body className="min-h-full flex flex-col">
        <TooltipProvider>{children}</TooltipProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
