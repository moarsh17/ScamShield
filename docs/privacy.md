# Privacy (DPDP Act 2023)

If code changes what we store, update this file in the same commit.

## What we store

| When | We store | Why | How long |
|---|---|---|---|
| A check | Only an anonymous count: input type, score, verdict, scam type, time taken (`check_events`) | Dashboard totals, speed numbers | Until demo reset |
| A report | Random device ID, the reported UPI ID / number / sender / link, scam type, flag names, channel, time (`reports`) | Fair counting, dashboard | Until the user deletes it (`DELETE /me`) |
| A report | Network hash: `HMAC-SHA256(secret, IP + UTC date)`, first 16 hex chars. Changes every day, can't be turned back into an IP | Abuse protection (one network can't count twice a day) | 7 days (`NET_HASH_RETENTION_DAYS`), then set to empty |
| "Result is wrong" (`POST /feedback`) | Random device ID, check id, the result's score / verdict / scam type / flag names, the optional AI score, the user's reason from a fixed list, rules version. The UPI ID or SMS sender header **only if the user ticks the box** (never phone numbers or links) (`feedback`) | A reviewer can fix rules that are wrong | Until the user deletes it (`DELETE /me`) or demo reset |
| Per target | Report counts, distinct devices / networks, first/last seen, status, top scam type (`targets`) | Community status, dashboard | Recomputed when reports are deleted |

## Never stored
Name, phone number of the user, readable IP address, location, message text, screenshots, QR images, contacts, SMS inbox. Checks are analysed in memory and thrown away.

## Who else sees data
- **Screenshots** (`POST /check/image` with `kind=screenshot`) are sent to Google Gemini only to read the text. On the free tier Google may use inputs to improve its products. QR images are decoded on our server and never sent anywhere.
- `POST /explain` sends the message text to Gemini. The UI calls it only when the user taps "Ask AI to double-check", and says so under the button. For a screenshot it sends the text already read from it, never the image.
- **Voice input** uses the browser's own speech recognition (Web Speech API). In Chrome, the audio goes to Google's speech service to become text; we only receive the typed text, and only if the user then taps Check. Read-aloud uses the device's voices. When the device has no voice for the language (e.g. Windows without a Hindi voice), Chrome or Edge may use an online voice, which sends the answer text to Google or Microsoft.
- **Share target** (Android): shared text and screenshots stay on the phone (service worker Cache Storage) until `/share` reads them once and deletes them; then the normal check runs. The browser extension passes the selected text in the URL `#fragment`, which is never sent to a server.
- Supabase hosts the Postgres database. Row Level Security is on for every table, with no policies, so Supabase's public API can't read them; only our backend (direct Postgres connection) can.

## Protections
- Consent checkbox (`consent: true`) is required before a report is accepted.
- `DELETE /me` deletes every report and every feedback made from this browser's device ID.
- The reviewer screen (`/review`) needs `ADMIN_TOKEN`; the token is kept in the tab's sessionStorage, never in the URL.
- Reported targets are masked on the dashboard until 3 devices on 2 networks reported them (`community` status). This protects people from false accusations.
- No login, no tracking cookies. No permissions, except the microphone while the user uses "Speak" and the camera for "Take a photo".
