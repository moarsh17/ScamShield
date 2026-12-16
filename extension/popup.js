import { getAppUrl, openCheck } from "./shared.js";

const form = document.getElementById("form");
const text = document.getElementById("text");

getAppUrl().then((u) => {
  document.getElementById("where").textContent = new URL(u).host;
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  await openCheck(text.value);
  window.close();
});

// Ctrl/Cmd + Enter checks, like the web app.
text.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) form.requestSubmit();
});
