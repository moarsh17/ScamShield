import { getAppUrl, normaliseAppUrl } from "./shared.js";

const input = document.getElementById("url");
const msg = document.getElementById("msg");

getAppUrl().then((u) => (input.value = u));

document.getElementById("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const origin = normaliseAppUrl(input.value);
  if (!origin) {
    msg.className = "err";
    msg.textContent = "Use an https:// address (or http://localhost for testing).";
    return;
  }
  await chrome.storage.sync.set({ appUrl: origin });
  input.value = origin;
  msg.className = "ok";
  msg.textContent = "Saved.";
});
