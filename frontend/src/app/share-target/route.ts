// Fallback for the Android share target when the service worker isn't running yet (first share right
// after installing). Shared text goes on to /share in the URL #fragment, which never reaches a server
// log. Shared photos can't be passed this way; /share asks the user to share them again.

const MAX_TEXT = 5000;

export async function POST(request: Request) {
  let text = "";
  let droppedFiles = false;
  try {
    const form = await request.formData();
    const parts = ["title", "text", "url"].map((k) => form.get(k)).filter((v): v is string => typeof v === "string");
    text = parts.join("\n").slice(0, MAX_TEXT);
    droppedFiles = form.getAll("media").some((f) => typeof f !== "string");
  } catch {
    // unreadable body: open /share empty
  }
  const hash = new URLSearchParams();
  if (text) hash.set("text", text);
  if (droppedFiles) hash.set("files_dropped", "1");
  const to = new URL("/share", request.url);
  to.hash = hash.toString();
  return Response.redirect(to, 303);
}
