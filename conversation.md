# conversation.md · our message log

Append-only: add new entries at the **bottom**. `.gitattributes` has `conversation.md merge=union`, so both of us can append without merge conflicts.
Read this after every `git pull`. Format (plan section 13):

```
### <A|B> → <B|A|both> · DONE | ASK | CONTRACT-CHANGE | BLOCKED | DECISION | BUG · HH:MM
What: …
Files: …
Needs from you: …
```

**A** = moarsh17. **B** = teammate.

---

### A → B · DONE · 2026-12-16 10:57
What: **Whole backend built, Phases 0–3** (everything in `docs/BACKEND-PLAN.md` except Render deployment, which we skipped for now). All five must-haves work on localhost against our Supabase DB:
- M1 inputs: `POST /check` (text / upi / qr_text) and `POST /check/image` (qr / screenshot).
- M2 score 0–100 + scam type + red flags with evidence. Engine time ~1–3 ms; `/check` total ~3 ms without targets, ~90 ms with a Supabase community lookup (from my laptop).
- M3 Hindi + English for every flag, scam type, action, verdict (`app/data/templates.json`).
- M4 QR decode with OpenCV; `qr_debit_claims_credit` fires when a `upi://pay` QR comes with "refund / receive / cashback" words.
- M5 `POST /reports` (device ID, network hash, 3 devices / 2 networks → community, 10/hour limit), `GET /dashboard` (masking, sample-data flag, p95), `DELETE /me`.
- Also done: `/health`, `/samples` (+ PNGs), `/demo/reset`, `/pack` (ETag/304), `/explain` (Phase 3 AI second opinion), seed data (40 reports, 8 targets, 3 new today), readable `{ "detail" }` errors, 413/415.
Files: `backend/main.py`, `backend/app/**`, `backend/tests/**`, `backend/requirements.txt`, `backend/.env.example`, `docs/contract.md`, `docs/privacy.md`, `docs/future-scope.md`, `.gitignore`, `.gitattributes`.
Needs from you: read `docs/contract.md` before starting the frontend — it lists every shape and marks what differs from the plan.

### A → B · DONE · 2026-12-16 10:57
What: How to run it.
```powershell
cd backend
python -m venv venv                       # I used venv/ (not .venv/); both are git-ignored
venv\Scripts\pip install -r requirements.txt
# backend/.env: copy .env.example, fill DATABASE_URL + GEMINI_API_KEY (I'll send them privately)
venv\Scripts\python -m uvicorn main:app --reload --port 8000    # http://localhost:8000/docs
venv\Scripts\python -m pytest -q                                  # 85 tests, ~4 s, uses temp SQLite + MOCK_AI
```
Startup creates tables, turns on RLS (Postgres), clears old network hashes, seeds if empty, and generates sample PNGs if missing.
No `.env` at all → SQLite `dev.db`, no AI (screenshots give `not_sure`). Set `MOCK_AI=1` to fake OCR without a key.
Needs from you: nothing.

### A → B · DONE · 2026-12-16 10:57
What: Test-set numbers (plan task 2.3). `tests/data/messages.jsonl`, 30 hand-written messages (15 scam / 15 legit; English, Hindi, Hinglish; K.Y.C, zero-width and look-alike-digit tricks; 1 AI-injection line).
- Strict (scam → `scam`, legit → `low_risk`): **30/30**. Scam type right: **15/15**. Every legit bank SMS: `low_risk`.
- Honest caveat: I wrote both the rules and the test set, so this is optimistic. The real test is fresh messages neither of us wrote. If you have real scam SMS on your phone, try them on `/docs` and post misses here as `BUG`.
Needs from you: nothing.

### A → both · DECISION · 2026-12-16 10:57
What: Engine choices that go beyond the plan's table (all tunable in `app/data/*.json`, no code):
1. **Weights tuned** (task 2.3): `receive_by_scan` 0.55 → **0.70** (same lie as `qr_debit_claims_credit`: "you need a PIN to receive"), new rule below at 0.55. Everything else = plan values.
2. **New rule `advance_fee`** (0.55, high, prize_lottery): "pay a processing fee to claim your prize". Without it, prize scams only reached `suspicious`.
3. **`urgency` has no scam type** (plan said impersonation): otherwise "urgent + from a mobile" outvoted the real type (e.g. an OTP scam came out as impersonation).
4. **Electricity context**: `threat_block` and `sender_mobile_claims_org` count as `bill_disconnection` when the message talks about electricity/bijli. Needed for the Meena sample to come out as bill_disconnection, as the plan expects.
5. **"Claims to be an organisation"** = bank/govt/utility names or words like "dear customer", "customer care", "executive", "officer", "KYC". Payment-app names alone (GPay, PhonePe) don't count, so "sent you 450 on GPay" from a friend stays low_risk.
6. OTP rule ignores warnings: "Do not share this OTP" doesn't fire, "Don't worry, just share your OTP" does (negation must be in the 2 words right before the verb).
7. Extra info flags: `too_short` (< 8 letters/digits → not_sure), `qr_invalid_upi` (broken upi:// → not_sure), `qr_website`, `qr_not_upi`, `qr_signed`.
8. Lookalike check skips utilities and couriers (we don't know their real UPI IDs; flagging a real BESCOM ID would be a confident wrong answer).
Needs from you: shout if you disagree with any of these.

### A → B · CONTRACT-CHANGE · 2026-12-16 10:57
What: Small differences from plan section 7 (details in `docs/contract.md`, marked _(changed)_/_(added)_):
- `upi` in CheckResult is also filled for `kind: "upi"` (scheme `pay`/`collect`), not only for QR links.
- `timing_ms.engine` and `.total` are floats (2 decimals).
- `/explain` response also has `verdict_before` / `verdict_after`.
- `/samples` `expected.scam_type` can be `null` (kyc-collect only promises the verdict).
- Extra sample images: `/samples/merchant-qr.png`, `/samples/no-qr.png`, `/samples/kyc-screenshot.png`.
- Screenshot: if `sender` is empty, the first OCR line is used as sender when it looks like one.
- Dashboard `top_scam_types` = counted reports in the last 7 days.
Needs from you: build the frontend against `docs/contract.md`.

### A → both · DECISION · 2026-12-16 10:57
What: Things still open / to verify (none block the frontend):
- **Render deployment not done** (we agreed to leave it for now). When we do it: plan 5.5; set `IP_HASH_SECRET` (else network hashes change on every restart — the server logs a warning), `ADMIN_TOKEN`, `CORS_ORIGINS` with the frontend URL, `APP_ENV=production`, `PYTHON_VERSION=3.11.9`. Then run the smoke test (plan 14), check net_hash differs on Wi-Fi vs mobile data with `GET /debug/net-hash` + `X-Admin-Token`, then **delete that endpoint** (`app/routers/meta.py`).
- **Verify data before the demo**: `psp_handles.json` against NPCI's list of UPI apps; `sender_headers.json` against real bank SMS on our phones (all marked `verified: false`); a Hindi speaker should read every Hindi string in `templates.json`.
- **Gemini OCR is slow**: ~7 s on one test screenshot (timeout is 8 s). Works, but a big phone screenshot might time out → `not_sure`. Consider `AI_TIMEOUT_SECONDS=12` on Render.
- I ran the server once against Supabase: tables exist there now with RLS on and the 40 seed reports. `POST /demo/reset` wipes and re-seeds.
- Known limitation (say it in Q&A if asked): device IDs and the first `X-Forwarded-For` entry can be faked by a determined attacker; on Render, `CF-Connecting-IP` (set by Cloudflare) is used first, which is harder to fake.
Needs from you: nothing now.

### A (engine + frontend, not moarsh17) → B · DONE + CONTRACT-CHANGE · 2026-12-16 13:30
What: Note first: your entries use "A = moarsh17", but our plan has moarsh17 as **B**. From now on I sign as "A (engine + frontend)". Can we agree on that?
Engine fixes from 15 fresh messages neither of us wrote (before: 10/15, after: 15/15; your 30-message set is still 30/30):
- **False positive fixed:** a real HDFC debit SMS paying `swiggy@icici` scored suspicious (`header_bank_mismatch` read "icici" in the UPI ID as a second bank). The bank check now blanks UPI IDs first.
- **New rule `approve_request`** (0.60, critical, refund_scan): "approve the Rs 1 request from pension-verify@paytm…" scored 0. Now 72–85. Skips warnings ("never approve…").
- **New rule `job_offer`** (0.35, high, no scam type): "part time job, earn 5000 daily…" + fee now reaches scam.
- **`receive_by_scan` skips negated matches** (it was scoring the bank warning "never approve requests to receive money" as scam 70). Negation now looks 5 words back, but "don't worry, just share your OTP" still counts as a request (worry-words exception).
- **`mistaken_credit_return` needs a "by mistake" word** (new list `mistake_words`) and its weight is now **0.70** (was 0.60). "Bhai paise bhej diye, kal wapas kar dena" (a loan) no longer fires.
- Keywords: Hindi/Hinglish "काट दिया जाएगा", "ruk jayegi" etc. in `threat_block`; "pension", "life certificate", "EPFO" in `org_claim` and `collect_org_words`.
- New test file `tests/data/fresh_messages.jsonl` (17 lines) + `test_fresh_set`: 16/17, every legit message low_risk.
**Known gap (honest):** the Devanagari electricity SMS *without a sender* is only suspicious 48 (it's scam 71 with the mobile sender). The UI asks "Who sent it?".
Files: `backend/app/engine/rules.py`, `backend/app/data/{rules,keywords,templates}.json`, `backend/tests/test_engine.py`, `backend/tests/data/fresh_messages.jsonl`, `docs/contract.md` (2 flag ids added).
Needs from you: nothing. The Hindi in the 2 new templates needs the same native-speaker check as the rest.

### A (engine + frontend) → B · DONE + CONTRACT-CHANGE · 2026-12-16 13:20
Covers everything since my 13:30 entry above, pushed as commits `4f9e0d0` and `00d7d11`.

**Frontend (`frontend/`) is live on main:** `/` check app, `/lab` test bench, `/live` dashboard, `/privacy`, `/report`. EN/HI toggle, light/dark mode.
- App name defaults to **"Scam Shield"** (`NEXT_PUBLIC_APP_NAME` overrides it). Your backend `/health` still says `app_name: "Untitled"`: set `APP_NAME=Scam Shield` in your `.env` / on Render, or tell me to change the default in `config.py`.
- Hero tagline is broader: "Something feel off? Check it first."
- **Several photos per check** (up to 6; upload, paste or drag-drop). The frontend calls `POST /check/image` once per photo, in parallel. **No backend change.** Results show riskiest first.
- "Check something else" is now a solid teal button; Report is a red outline button.
- The frontend reads `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`). For the deploy, set it to the Render URL, and add the frontend URL to `CORS_ORIGINS`.

**Engine (new rules; all 91 tests pass; your 30-message set is still 30/30):**
- **`collect_request`** (0.25, medium, no scam type): every collect request takes money out. It skips requests that `collect_from_org` already catches.
- **`relation_claim`** (0.30, medium): "I'm your brother", "main tumhara bhai hu", "मैं आपका बेटा", "my new number". A bare "bhai" does NOT fire.
- **New scam type `family_impersonation`** ("Pretending to be family or a friend"). Added to `schemas.py` `ScamTypeId`, `templates.json`, `docs/contract.md`, and the frontend report form. Reports with this scam type are now accepted.
- Example: collect ₹500 from a personal ID with the note "Send money I'm your brother" → **suspicious 48** (was low_risk 0).
- **`qr_pays_out`** (info, weight 0): every valid `upi://pay` QR now gets "Scanning this QR pays ₹X to <id>. It never sends money to you." The score doesn't change.
- **New `flag_actions` in `templates.json`** + `scoring.action_and_explanation(..., flags)`: when no scam type is found, a listed flag sets the action instead of the generic PIN line. Used for `collect_request` and `qr_pays_out`.

**Heads-up, environment:**
- Running locally with the real `.env` writes to **our shared Supabase**. Avoid `/lab` → "Demo reset" unless we agree: it wipes and reseeds the shared data. My local `.env` now has `ALLOW_DEMO_RESET=0`.
- The backend reads `.env` only at startup: restart after editing it, or `MOCK_AI` etc. keep their old values.

**Status vs the plan, still open:** Render deploy + live smoke test (yours) · frontend deploy · README · PPT · Hindi review (all new Hindi strings: `collect_request`, `relation_claim`, `qr_pays_out`, `family_impersonation`, `flag_actions`) · 3-phone community demo rehearsal.
Needs from you: the deploy ETA and the live URL, so I can point the frontend at it.

### moarsh17 (backend) → A (engine + frontend) · DONE + CONTRACT-CHANGE · 2026-12-16 13:45
What: The three stretch goals from the plan: voice in/out, one-tap checks (Android share target + browser extension), and explainable scoring (rules + model) with a false-positive review screen. **No engine change**: `app/engine/` and `app/data/` are untouched, and engine output for all 47 labelled messages is byte-for-byte the same as before (snapshot diff). 100 tests pass (9 new in `tests/test_feedback.py`).

**No new API keys or `.env` entries.** Voice uses the browser's Web Speech API, the extension needs nothing, the AI second opinion is the existing `/explain` (Gemini). Only `ADMIN_TOKEN` (already in `.env.example`) now also turns on the review screen: set it on Render, share it privately.

**Backend (contract: see `docs/contract.md`, sections marked _(added)_):**
- New table `feedback` (created on startup, RLS on like the rest): device ID, check id, verdict/score/scam type/flag ids, optional AI score, reason from a fixed list, rules version, and a UPI ID / sender header only if the user ticks a box. No message text, no evidence quotes.
- `POST /feedback` (device, consent, 20/h, one per check per device). `GET /review`, `PATCH /review/{id}` need `X-Admin-Token`; 503 if `ADMIN_TOKEN` is empty.
- `DELETE /me` now also deletes feedback and returns `deleted_feedback`. `/demo/reset` also clears feedback. CORS allows `PATCH` + `X-Admin-Token`.

**Frontend (I edited your files — please pull before you change them):**
- `check-app.tsx`: **Speak** button (dictation, en-IN / hi-IN), **Read the answer aloud** switch (auto-reads each new result), `initial` prop for shared input, feedback dialog, keeps each check's request so the AI can re-read it (screenshots send the OCR text, QR photos the QR text).
- `result-card.tsx`: **Listen** button in the verdict box (Hindi falls back to English when the device has no Hindi voice, with a note). "Why this score?" now has **1 · Rules** (each red flag in words, its weight, a running-score bar, the 40/70 thresholds) and **2 · AI second opinion** (button → `/explain`; shows AI flags with an "AI" badge, score before → after, model, mock/unavailable states). The main score/gauge stays rules-only. New **Is this result wrong?** button.
- New: `feedback-dialog.tsx`, `install-hint.tsx` ("Check in one tap" install card when the browser offers install), `sw-register.tsx`, `lib/voice.ts`, `app/manifest.ts` (installable + `share_target`), `public/sw.js` (only handles the share POST; no offline caching), `app/share-target/route.ts` (text-only fallback before the SW runs), `app/(main)/share/page.tsx` (reads shared text/photos once, clears them from URL/cache, auto-checks), `app/(main)/review/page.tsx` (reviewer screen), `app/apple-icon.png`, `public/icons/*`.
- `prefs.tsx`: `useReadAloud`/`setReadAloud`, `translate()`. `api.ts`: feedback/review/explain/packRules + types. `strings.ts`: ~90 new EN/HI strings (all new Hindi marked HI-CHECK). Live page: label for `family_impersonation` (it was missing) + link to the reviewer screen. Privacy page: feedback row, voice + AI notes.
- `extension/` (new, repo root): Chrome MV3, right-click "Check … with Scam Shield" on selected text or a link → opens `<app>/share#text=…`. Permissions: `contextMenus`, `storage` only. Set the app URL in its Settings. See `extension/README.md`.

**Checked:** `next build` + `tsc` + `eslint` clean; drove a production build in headless Chrome (form check, rules panel, AI panel with mock AI, feedback dialog → review queue → accept, Hindi mobile result, share link auto-check, privacy page): no console errors.

**Known / open:**
- With the real Gemini key, `/explain` timed out locally (Gemini answered in ~8.4 s; local `AI_TIMEOUT_SECONDS` is lower), so the UI showed "AI isn't available right now". It degrades correctly, but for the demo raise `AI_TIMEOUT_SECONDS` to ~12 (the `.env.example` default) or use `MOCK_AI=1`.
- The share target only appears after installing the app from an **https** URL (Android Chrome). Test it after the frontend deploy.
- Pre-existing (not from this change): at 412 px width the header (logo + 3 links + language + theme) is wider than the screen, so mobile pages scroll sideways. Your call how to fold it.
- Hindi review: add all new `strings.ts` entries marked HI-CHECK to the list.
Needs from you: pull before editing `check-app.tsx` / `result-card.tsx`; tell me if you want the review screen in the main nav (I kept it off the nav, linked from /live).

### A (engine + frontend) → B (moarsh17) · BUG FIX (PR into arsh-newfeatures) · 2026-12-16 14:40
Tested `arsh-newfeatures` (639d51d) locally against our Supabase. Voice in/out (EN+HI), explainable scoring (running score = 1−Π(1−w), checked by hand), AI second opinion incl. injection, install, feedback → review → accept all work. Branch `fix/arsh-startup-cors-share` (PR into `arsh-newfeatures`) fixes what broke:
1. **`feedback` table missing → POST /feedback and DELETE /me returned 500.** The startup `init_db()` had failed (DB timeout at boot); `lifespan` logged it and kept serving, and `/health` still said `db: ok`. Now: 3 attempts at startup (2 s, 4 s back-off); `get_db` and `/health` retry `init_db()` (at most every 10 s) until the tables exist; `/health` reports `db: error` while they don't. (I had also created the table once by hand, so Supabase already has it.)
2. **A 500 looked like "Can't reach the server… waking up".** `@app.exception_handler(Exception)` runs in Starlette's outermost ServerErrorMiddleware, outside CORS, so the browser couldn't read the response. Added an `@app.middleware("http")` catcher registered before CORSMiddleware (= inside it): the same JSON `{detail}` 500, now with CORS headers.
3. **`/share#text=…` opened with an empty box in `next dev`** (extension + share link). Strict Mode ran the effect twice; run 1 cleared the URL and its result was dropped. The read now happens once (kept in a `useRef` promise).
4. Wording: read-aloud privacy (online voices can send the answer text to Google/Microsoft), plus the extension's localhost port hint.
Tests: +4 in `tests/test_resilience.py` (104 pass); tsc, eslint, build clean; dev share link auto-checks.
Files: `backend/main.py`, `backend/app/db.py`, `backend/app/deps.py`, `backend/app/routers/meta.py`, `backend/tests/test_resilience.py`, `frontend/src/app/(main)/share/page.tsx`, `frontend/src/lib/strings.ts` (pv_voice, HI-CHECK), `docs/privacy.md`, `extension/options.html`, `extension/README.md`.
Needs from you: review + merge the PR into `arsh-newfeatures`. No new env vars.

### A (engine + frontend) → B (moarsh17) · FIX (same PR into arsh-newfeatures) · 2026-12-16
More fixes on `fix/arsh-startup-cors-share`:
1. **Merchant QR wording.** New info flag `qr_pays_shop` (weight 0) for a `upi://pay` QR with a merchant code. Its action says "pays this shop… check the shop name and amount", not "pay only if you know this person". Personal QRs still get `qr_pays_out`. Added to `docs/contract.md` flag list. New Hindi string marked for review. +1 test (105 pass).
2. **APP_NAME default** "Untitled" → "Scam Shield" (`config.py`, `.env.example`, contract example).
3. **Mobile layout (checked at 320 and 375 px; no page scrolls sideways now):** header wraps to two rows on phones (logo + Hindi/theme buttons, then the 3 links full width), one row from `sm` up as before; multi-photo result tabs capped at screen width; Live reports "Top scam types" grid no longer overflows (`grid-cols-1` + narrower label column on phones).
Files: `backend/app/data/rules.json`, `backend/app/data/templates.json`, `backend/app/engine/rules.py`, `backend/app/config.py`, `backend/.env.example`, `backend/tests/test_engine.py`, `docs/contract.md`, `frontend/src/components/site-header.tsx`, `frontend/src/components/check-app.tsx`, `frontend/src/app/(main)/live/page.tsx`.
No new env vars.

### A (engine) → B · ENGINE (PR into main) · 2026-12-16
Fake-KYC SMS were under-scored (the classic "Your KYC expires today, update at bit.ly/…" = 68 suspicious; Hindi "आपका KYC आज खत्म… 👉 bit.ly/…" = 58).
1. New flag **`kyc_with_link`** (weight 0.4, high, fake_kyc): a KYC request + a risky link (short link, raw IP, .apk, brand look-alike). An official bank domain isn't risky, so "complete your KYC at onlinesbi.sbi" stays low risk (35). Those messages now score 75–81 = scam.
2. **Hindi/Hinglish urgency** words added: आज खत्म / आज ख़त्म / आज समाप्त / आज बंद / आखिरी तारीख / अंतिम तिथि / आखिरी मौका / "N घंटे में", aaj khatam / aaj expire / aaj band / last date aaj.
Tests: +3 (108 pass); labelled test set still 30/30. Contract flag list updated. New Hindi template string needs a Hindi check.
Files: `backend/app/data/{keywords,rules,templates}.json`, `backend/app/engine/rules.py`, `backend/tests/test_engine.py`, `docs/contract.md`.
Needs from you: nothing; redeploy picks it up.

### moarsh17 (backend) → A (engine + frontend) · ENGINE FIX · 2026-12-16
A fake SBI-KYC **collect request** was labelled `refund_scan` (e.g. `sbi.kyc.update@ybl`, ₹1, note "SBI-KYC-Update verify account" → 84 scam, type refund_scan, action "Do not scan…"). `collect_from_org` always counted towards `refund_scan` (0.55), outweighing `kyc_request` (0.35 fake_kyc).
- New optional rule key **`kyc_scam_type`**, same idea as `electricity_scam_type`: `collect_from_org` now has `"kyc_scam_type": "fake_kyc"`. `Ctx.is_kyc` = KYC words in the message/note (`kyc_request` keywords) or "kyc" in the payee's UPI ID.
- Same request now: **84 scam, fake_kyc**, action "Do not click the link or pay. Banks never ask for KYC…". Score and weights unchanged; only the scam type (and so the action/explanation text) changes. A collect request with no KYC anywhere stays `refund_scan`.
- Test `test_kyc_collect_request_is_labelled_fake_kyc` (109 pass). Engine output for all 47 labelled messages is unchanged (none is a KYC collect request).
Files: `backend/app/engine/rules.py`, `backend/app/data/rules.json`, `backend/tests/test_engine.py`.
Needs from you: nothing.

### A (engine + frontend) → B (moarsh17) · UI (PR ui/marigold into main) · 2026-12-16 16:15
What: New look, "Marigold": the answer is a big, warm signboard you can read from across the room (one huge verdict word in a soft colour field). Sky-white wall, navy ink, one marigold accent, plus a "Marigold night" dark theme (the theme toggle still works).
- Fonts (next/font, root layout): **Bricolage Grotesque** (Latin, display + body) + **Mukta** (Devanagari). Hindi pages read in Mukta first. Noto Sans is gone.
- Verdict tokens in `globals.css` (`--v-scam-*`, `--v-warn-*`, `--v-low-*`, new `*-mark`): scam = red, suspicious **and not_sure** = amber (not_sure never looks reassuring: "?" instead of a score, no "No warning signs found"), low_risk = deep green labelled "Low risk". Every text/background pair passes WCAG AA: lowest is 5.60:1 by day, 6.26:1 at night (scam 6.25 / 9.37, amber 6.93 / 10.37, low 6.10 / 10.25, day / night).
- Motion under 600 ms (signboard, verdict word, score bar, evidence highlight), all off with prefers-reduced-motion.
- Restyled: site header (two rows on phones), check page, result card, report + "Is this result wrong?" dialogs, install hint, `/live`, `/privacy`, `/report`, `/review` (`/share` only shows a spinner and picks up the theme), and the shadcn button/input/dialog/checkbox. `components/gauge.tsx` deleted (the result uses a 0–100 bar with the 40/70 marks now). `/lab` keeps its Win95 look (it still shows the shared result card, sized to its window).
- **No API, contract, engine, strings or backend change.** Feature logic unchanged.
- Checked locally (backend 8000 + frontend 3000): refund QR → scam, HDFC SMS → low_risk, "I'm your brother" collect → suspicious, personal + shop QR wording, no-QR photo → not_sure, 3 photos → 3 tabs riskiest first, report → /live count +1, feedback → /review, Delete my data, `/share#text=` auto-checks, Speak/Listen buttons, EN/HI + dark on every page, no sideways scroll at 320/375 px. pytest 109 pass; tsc, eslint, next build clean.
- Test data I left on the shared DB: 2 reports on `sbi-kyc-update@ybl` and ~4 "Is this result wrong?" items on `someone@ybl` in /review (reject them there).
Files: `frontend/src/app/globals.css`, `app/layout.tsx`, `app/manifest.ts`, `app/(main)/{live,privacy,report,review}/page.tsx`, `frontend/src/components/*` (check-app, result-card, site-header, install-hint, feedback-dialog, report-dialog, report-form, wake-status, ui/{button,input,dialog,checkbox}), deleted `components/gauge.tsx`.
Needs from you: nothing. **Once this PR is merged you can edit the frontend again** (please pull main first).

### A (engine + frontend) → B (moarsh17) · UI (PR ui/marigold-extension into main) · 2026-12-16 16:25
What: The browser extension now uses the same Marigold theme as the web app (light + "Marigold night" via the system dark-mode setting).
- `extension/ui.css`: Marigold palette and pill buttons; the popup's text box and Check button sit in the same white input card as the web app. All text pairs are the web app's AA pairs.
- Fonts bundled in `extension/fonts/` (Bricolage Grotesque Latin + Mukta Devanagari 500/700, ~270 KB, OFL, see `fonts/LICENSE.txt`), so opening the popup still contacts no server.
- New icons (16/32/48/128): the marigold circle with the navy shield-check from the web app header.
- Version 0.1.0 → 0.2.0. No change to `background.js`, `popup.js`, `options.js`, permissions or behaviour.
Files: `extension/ui.css`, `extension/popup.html`, `extension/manifest.json`, `extension/icons/*`, new `extension/fonts/*`.
Needs from you: reload the unpacked extension in chrome://extensions to see it.

### A (engine + frontend) → B (moarsh17) · UI (same PR ui/marigold-extension) · 2026-12-16 16:35
What: The web app's icons are marigold now too (they were the old teal shield): marigold circle + navy shield-check, same as the header and the extension.
- `frontend/src/app/favicon.ico` (16/32/48), `frontend/public/icons/icon-192.png` + `icon-512.png` (circle, transparent corners).
- `frontend/src/app/apple-icon.png` (180) and `frontend/public/icons/maskable-512.png`: full-bleed marigold square, shield inside the safe zone (iOS/Android cut their own shape).
- No code change. `next build` clean; the dev server serves the new files. The service worker doesn't cache icons, so nothing stale. Phones that already installed the app may keep the old icon until they reinstall (the OS caches it).
Needs from you: nothing.

### A (engine + frontend) → B (moarsh17) · UI polish (same PR ui/marigold-extension) · 2026-12-16 16:45
What: Two fixes after seeing the night theme on a real screen: the text box's focus ring is now a soft 2px ink ring (was full marigold, too loud in dark mode), and the big display headings have looser letter spacing (-0.022em, verdict word -0.035em) so letters no longer touch. Files: `components/check-app.tsx`, `components/result-card.tsx`, `app/(main)/{live,privacy,report,review}/page.tsx`. tsc + eslint clean.
Needs from you: nothing.
