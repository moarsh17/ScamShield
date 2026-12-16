import type { MetadataRoute } from "next";

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Scam Shield";

// Installable app + Android share target: after installing, "Share → Scam Shield" from WhatsApp,
// Messages or the gallery sends the text or screenshot to /share-target (public/sw.js handles it).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${APP_NAME} · Check before you pay`,
    short_name: APP_NAME,
    description: "Check an SMS, QR code, screenshot or UPI ID for scam signs in a second. Hindi and English.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#eef3f6",
    theme_color: "#13223a",
    lang: "en-IN",
    categories: ["finance", "utilities", "security"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    share_target: {
      action: "/share-target",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        url: "url",
        files: [{ name: "media", accept: ["image/png", "image/jpeg", "image/webp", "image/*"] }],
      },
    },
  };
}
