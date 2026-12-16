// Shared by the background worker, popup and options page.
// The extension never reads pages and never calls the API itself: it opens the Scam Shield web app
// at /share with the text in the URL #fragment (a fragment never reaches any server log). The web app
// then runs the normal check, with voice, the AI second opinion and reporting.

export const DEFAULT_APP_URL = "http://localhost:3000";
export const MAX_TEXT = 5000;

export async function getAppUrl() {
  const { appUrl } = await chrome.storage.sync.get({ appUrl: DEFAULT_APP_URL });
  return String(appUrl || DEFAULT_APP_URL).replace(/\/+$/, "");
}

export function normaliseAppUrl(raw) {
  let u;
  try {
    u = new URL(String(raw).trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && !(u.protocol === "http:" && ["localhost", "127.0.0.1"].includes(u.hostname))) return null;
  return u.origin;
}

export async function openCheck(text) {
  const clean = String(text || "").trim().slice(0, MAX_TEXT);
  const base = await getAppUrl();
  const url = clean ? `${base}/share#${new URLSearchParams({ text: clean })}` : `${base}/`;
  await chrome.tabs.create({ url });
}
