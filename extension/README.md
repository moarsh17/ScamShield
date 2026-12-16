# Scam Shield browser extension

Check a message in one tap on a computer: select text on any page (WhatsApp Web, Gmail, a bank SMS in
Messages for Web), right-click, then choose **Check "…" with Scam Shield**. The web app opens and checks it
straight away. The toolbar button opens a box where you can paste text.

On Android phones the same one-tap flow uses the app's **share target**: install the web app, then
choose Share → Scam Shield on any message or screenshot (see `frontend/src/app/manifest.ts` and
`frontend/public/sw.js`).

## Install (Chrome, Edge, Brave)

1. Open `chrome://extensions` and switch on **Developer mode**.
2. Click **Load unpacked** and choose this `extension/` folder.
3. Open the extension's **Settings** and enter the web app address. Use the deployed `https://` URL, or
   `http://localhost:3000` (or whichever port it runs on) while you test locally.

Keyboard shortcut: **Alt+Shift+S** opens the paste box.

## How it works

- `background.js` adds two right-click items: one for selected text and one for links.
- `popup.html` is the paste box. `options.html` stores the web app address in `chrome.storage.sync`.
- Choosing **Check** opens `<app>/share#text=…`. The text travels in the URL fragment, which the browser
  never sends to any server. The page removes it from the address bar and runs the normal check.

## Privacy

- Permissions: only `contextMenus` and `storage`. There are no host permissions and no content scripts.
- The extension never reads a page and never calls the API itself. It sends nothing until you choose
  Check, and then only to the web app, under the web app's privacy notice.

## Limits

- Images can't be checked from the right-click menu. Save the image, then add it in the web app.
- Firefox is not supported yet: it needs `background.scripts` in place of `service_worker`.
