# Privacy (DPDP Act 2023)

If code changes what we store, update this file in the same commit.

## What we store

| When | We store | Why | How long |
|---|---|---|---|
| A check | Only an anonymous count: input type, score, verdict, scam type, time taken (`check_events`) | Dashboard totals, speed numbers | Until demo reset |
| A report | Random device ID, the reported UPI ID / number / sender / link, scam type, flag names, channel, time (`reports`) | Fair counting, dashboard | Until the user deletes it (`DELETE /me`) |
| A report | Network hash: `HMAC-SHA256(secret, IP + UTC date)`, first 16 hex chars. Changes every day, can't be turned back into an IP | Abuse protection (one network can't count twice a day) | 7 days (`NET_HASH_RETENTION_DAYS`), then set to empty |
| Per target | Report counts, distinct devices / networks, first/last seen, status, top scam type (`targets`) | Community status, dashboard | Recomputed when reports are deleted |

## Never stored
Name, phone number of the user, readable IP address, location, message text, screenshots, QR images, contacts, SMS inbox. Checks are analysed in memory and thrown away.

## Who else sees data
- **Screenshots** (`POST /check/image` with `kind=screenshot`) are sent to Google Gemini only to read the text. On the free tier Google may use inputs to improve its products. QR images are decoded on our server and never sent anywhere.
- `POST /explain` sends the message text to Gemini.
- Supabase hosts the Postgres database. Row Level Security is on for every table, with no policies, so Supabase's public API can't read them; only our backend (direct Postgres connection) can.

## Protections
- Consent checkbox (`consent: true`) is required before a report is accepted.
- `DELETE /me` deletes every report made from this browser's device ID.
- Reported targets are masked on the dashboard until 3 devices on 2 networks reported them (`community` status). This protects people from false accusations.
- No login, no permissions, no tracking cookies.
