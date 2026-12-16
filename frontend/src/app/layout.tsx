import type { Metadata, Viewport } from "next";
import { Geist_Mono, Noto_Sans, Noto_Sans_Devanagari } from "next/font/google";
import { InlineScript } from "@/components/inline-script";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PREFS_SCRIPT } from "@/lib/prefs";
import "./globals.css";

const noto = Noto_Sans({ variable: "--font-noto", subsets: ["latin"] });
const notoDeva = Noto_Sans_Devanagari({ variable: "--font-noto-deva", subsets: ["devanagari"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Scam Shield";

export const viewport: Viewport = { themeColor: "#0f766e" };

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
      className={`${noto.variable} ${notoDeva.variable} ${mono.variable} h-full antialiased`}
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
