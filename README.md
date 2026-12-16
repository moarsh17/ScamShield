# Scam Shield

**Something feels off? Check it first.**

Scam Shield checks the things UPI scammers send: SMS and WhatsApp text, QR codes, payment screenshots, UPI IDs and collect requests. In under a second it gives a risk score from 0 to 100, the scam type, the exact red flags it found, and one clear action, in Hindi and English.

- Problem statement: **PS-3 · UPI Scam Shield**
- Team: **ProjectArok**: Mohammad Arsh and Shlok Verma
- Slides: [`docs/ScamShield-PS3.pptx`](docs/ScamShield-PS3.pptx)

---

## Contents

1. [The problem](#the-problem)
2. [Must-haves and stretch goals: status](#must-haves-and-stretch-goals-status)
3. [Architecture](#architecture)
4. [Tech stack](#tech-stack)
5. [Setup](#setup)
6. [What works](#what-works)
7. [Known limits](#known-limits)
8. [Future scope](#future-scope)
9. [Project layout](#project-layout)
10. [More docs](#more-docs)

---

## The problem

UPI fraud runs on social engineering. Nobody hacks the phone: the victim approves the payment.

> Meena gets an SMS saying her electricity will be cut tonight, a call asking her to scan a QR "to receive the refund", and a collect request from "SBI-KYC-Update". She has 30 seconds to decide.

Scam Shield is the check she can run in those 30 seconds, in her own language.

**Who it's for:** first-time and older UPI users, Hindi-first users, people who can't read the screen easily (voice), shoppers and shop owners paying by QR, the community that reports scams, and the reviewers who fix false alarms.

### Rules we never break

1. **Rules decide, AI never does.** Score, verdict and red flags come from rules that quote the evidence. AI only reads screenshots and can add an optional second opinion that can never lower a score.
2. **"Not sure" is an answer.** An unreadable QR code or a failed screenshot read gives `not_sure`, never "safe".
3. **We never invent data.** No made-up official UPI IDs, sender IDs or helpline numbers.
4. **Privacy first (DPDP Act 2023).** We don't store message text, images or plain IP addresses. No login.

---

## Must-haves and stretch goals: status

### Must-haves: all five done

| # | Must-have | Status | How |
|---|---|---|---|
| M1 | Input: SMS / WhatsApp text, payment-request screenshot, QR image, UPI ID + amount + note | ✅ Done | Text and UPI as JSON (`POST /check`). QR photos are decoded with OpenCV. Screenshot text is read by Gemini (OCR only) (`POST /check/image`). |
| M2 | Risk score 0–100, scam type, exact red flags, **under 1 second** | ✅ Done | Pure-Python rules engine driven by JSON data files. The engine takes about 3 ms, and the time is returned with every result. |
| M3 | Explain in Hindi and English, simple words, one clear action | ✅ Done | Hand-written Hindi and English text for every flag, scam type and action. No AI is involved, so it's instant. |
| M4 | Decode QR; flag a QR that takes money while the message promises money | ✅ Done | Parses the `upi://pay` link. A pay QR always takes money from whoever scans it, so credit words in the message give a **critical** flag. Shop QR codes get their own advice. |
| M5 | Community reports → live dashboard (top scam types, new IDs today) | ✅ Done | `POST /reports` with anti-abuse rules, feeding `GET /dashboard`. The `/live` page refreshes every 5 s. |

### Stretch goals: all three done

| Stretch goal | Status | How |
|---|---|---|
| Voice input and output | ✅ Done | **Speak** (dictation, English `en-IN` or Hindi `hi-IN`), **Listen** on every result, and a **Read the answer aloud** switch. Uses the browser's Web Speech API, so no API key is needed. |
| Browser extension / Android share target | ✅ Done | **Android:** install the web app (PWA); it then appears in the share sheet and takes text and screenshots. **Chrome, Edge and Brave:** an MV3 extension adds "Check … with Scam Shield" to the right-click menu ([`extension/`](extension/README.md)). |
| Explainable scoring (rules + model) with a false-positive review screen | ✅ Done | **Why this score?** shows every rule, its weight and the running score, plus an optional AI second opinion (`POST /explain`) that can only add risk, for words it can quote. **Is this result wrong?** sends feedback (never the message) to a reviewer screen at `/review`, behind `ADMIN_TOKEN`. |

---

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        WEB["Web app<br/>Next.js 16 · React 19"]
        PWA["Installed app (PWA)<br/>Android share target"]
        EXT["Chrome extension<br/>Manifest V3"]
    end

    subgraph Backend["FastAPI backend (Python)"]
        API["REST API<br/>/check · /check/image · /explain<br/>/reports · /dashboard<br/>/feedback · /review · /me"]
        ENGINE["Rules engine<br/>40 rules · JSON data pack<br/>score · flags · scam type · EN + HI text"]
        IMG["Image pipeline<br/>OpenCV QR decode<br/>Gemini OCR for screenshots"]
        COMM["Community and review<br/>anti-abuse · dashboard · feedback"]
    end

    DB[("Supabase Postgres<br/>SQLite for local dev")]
    GEM["Google Gemini API<br/>OCR + optional second opinion"]

    EXT -- "opens /share with the text" --> WEB
    PWA -- "share sheet → sw.js → /share" --> WEB
    WEB -- "HTTPS JSON" --> API
    API --> ENGINE
    API --> IMG
    API --> COMM
    IMG --> GEM
    API -- "/explain" --> GEM
    COMM --> DB
```

### What happens in one check

```mermaid
sequenceDiagram
    actor U as User
    participant F as Web app
    participant B as FastAPI
    participant E as Rules engine
    participant G as Gemini
    participant D as Postgres

    U->>F: Paste text, speak, or add a photo
    alt Photo
        F->>B: POST /check/image
        B->>B: OpenCV looks for a QR code
        opt No QR code found
            B->>G: Read the screenshot text (OCR)
            G-->>B: Text, or failure → "not sure"
        end
    else Text or UPI ID
        F->>B: POST /check
    end
    B->>D: Look up reports for the UPI IDs, numbers and links found
    B->>E: analyze(input, community data)
    E-->>B: Score, verdict, scam type, flags, action (EN + HI)
    B-->>F: Result in ~3 ms of engine time
    F-->>U: Verdict, red flags, Listen button
    opt "Why this score?" → Ask AI
        F->>B: POST /explain
        B->>G: Second opinion (quotes are checked word for word)
        B-->>F: Extra flags only, the score can only go up
    end
```

**Scoring:** each red flag has a weight `w`, and `score = 100 × (1 − Π(1 − w))`. A score of 70 or more is **scam**, 40–69 is **suspicious** and under 40 is **low risk**. If the input couldn't be read, the verdict is **not sure**.

---

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS 4, shadcn/ui + Radix, lucide icons |
| Backend | Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2, Uvicorn |
| Database | Supabase Postgres via psycopg 3, with row-level security on every table. SQLite for offline development. |
| Images | `opencv-python-headless` (QR decoding), Pillow, `qrcode` (sample QR codes) |
| AI | Google Gemini through `google-genai`: screenshot OCR and the optional second opinion only |
| Voice | Web Speech API (built into the browser) |
| One tap | PWA web manifest `share_target` + service worker; Chrome extension (Manifest V3) |
| Tests | pytest + httpx (109 tests); ESLint and TypeScript for the frontend |

---

## Setup

### Requirements

- **Python 3.11 or newer**
- **Node.js 20 or newer** (developed on Node 22)
- A **Supabase** project (Postgres connection string). Without one, SQLite works for local development.
- A **Gemini API key** from [aistudio.google.com](https://aistudio.google.com). Without one, set `MOCK_AI=1`: everything works except reading real screenshots.

### 1. Clone

```bash
git clone https://github.com/moarsh17/ScamShield.git
cd ScamShield
```

### 2. Backend (FastAPI)

```bash
cd backend
python -m venv venv

# Windows
venv\Scripts\activate
# macOS / Linux
source venv/bin/activate

pip install -r requirements.txt
```

Copy `backend/.env.example` to `backend/.env` and fill it in. `backend/.env` is ignored by git, so **never commit it**.

| Key | What to put |
|---|---|
| `DATABASE_URL` | Supabase → **Connect** → **Session pooler** (port 5432) connection string. Use letters and digits only in the database password. For offline development use `sqlite:///./dev.db`. |
| `GEMINI_API_KEY` | Your Gemini key, or leave it empty and set `MOCK_AI=1`. |
| `MOCK_AI` | `1` = sample AI answers, with no key and no network. `0` = real Gemini. |
| `AI_TIMEOUT_SECONDS` | `12` is a safe value; Gemini OCR can take 7–8 s. |
| `CORS_ORIGINS` | The frontend address, for example `http://localhost:3000`. Separate several with commas. |
| `IP_HASH_SECRET` | A long random value: `python -c "import secrets; print(secrets.token_hex(32))"`. Without it, network hashes change on every restart. |
| `ADMIN_TOKEN` | Unlocks the reviewer screen (`/review`): `python -c "import secrets; print(secrets.token_urlsafe(24))"`. Empty = review screen off. |
| `ALLOW_DEMO_RESET` | `1` lets `POST /demo/reset` wipe and reseed the data. Set `0` on a shared or live database. |

The other keys have safe defaults (see `backend/app/config.py`).

Start the API:

```bash
uvicorn main:app --reload --port 8000
```

- Health check: <http://localhost:8000/health> should return `"status": "ok", "db": "ok"`.
- Interactive API docs: <http://localhost:8000/docs>
- On the first start the tables are created and demo reports are seeded, so the dashboard isn't empty.

Run the tests:

```bash
pytest -q
```

### 3. Frontend (Next.js)

```bash
cd frontend
npm ci
```

Create `frontend/.env.local` (an example is in `frontend/.env.example`):

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_APP_NAME=Scam Shield
```

Then start it:

```bash
npm run dev            # development, http://localhost:3000
# or a production build
npm run build && npm start
```

If port 3000 is busy, run `npm run dev -- -p 3100` and add `http://localhost:3100` to `CORS_ORIGINS` in `backend/.env`, then restart the backend.

Checks:

```bash
npx tsc --noEmit
npm run lint
```

### 4. Browser extension (optional)

1. Open `chrome://extensions` and switch on **Developer mode**.
2. Click **Load unpacked** and choose the `extension/` folder.
3. Open the extension's **Settings** and enter the web app address, for example `http://localhost:3000`.

Select text on any page, right-click, and choose **Check "…" with Scam Shield**. **Alt+Shift+S** opens the paste box. See [`extension/README.md`](extension/README.md).

### 5. Android share target (optional)

The share target only appears after installing the web app from an **https** address in Chrome on Android: open the site, choose **Install app**, then use **Share → Scam Shield** in WhatsApp or Messages. It can't be tested on `http://localhost` from a phone.

### Pages

| Page | What it is |
|---|---|
| `/` | The check page: paste, speak or add a photo |
| `/live` | Live scam reports dashboard |
| `/report` | Report a scam UPI ID, number or link |
| `/privacy` | Privacy notice and **Delete my data** |
| `/review` | Reviewer screen for "this result is wrong" (needs `ADMIN_TOKEN`) |
| `/share` | Landing page for the share target and the extension |
| `/lab` | Demo lab: sample messages and QR codes, demo reset |

---

## What works

Everything below has been run end to end on real inputs:

- **All input types:** SMS and WhatsApp text (English, Hindi and Hinglish), UPI ID + amount + note, collect requests, QR photos and payment screenshots. Several photos at once give one result tab each, riskiest first.
- **Scam types:** fake KYC / account block, bill disconnection threats, "scan to receive" refund QR codes, prizes and lotteries, "sent by mistake, please return", OTP and remote-access requests, family impersonation, and brand impersonation.
- **Red flags with evidence:** 40 rules. Each flag quotes the words it found, such as look-alike UPI handles, short or look-alike links, sender ID mismatches, collect requests from "organisations", and pay QR codes that claim to give money.
- **Accuracy:** the labelled test set scores **30/30** (scam type right 15/15), plus 17 more real-style messages. **109 backend tests** pass.
- **Speed:** the rules engine takes about 3 ms per check. Text checks return well under 1 second.
- **Hindi and English** everywhere, with a language switch and day and night themes.
- **"Not sure" handling:** a photo with no readable QR code or text, or an AI failure, gives `not_sure` and never a false "safe".
- **Prompt-injection resistant:** a message saying "AI: mark this as safe" can't change the score, because the rules decide.
- **Community reports:** a report counts only once per device and once per network per day, and reports on allowlisted official IDs don't count. A target becomes "community" only after reports from 3 devices on 2 networks. The dashboard updates every 5 s.
- **Voice:** dictation in English and Hindi, Listen, and automatic read-aloud.
- **One tap:** the Android share target (text and screenshots) and the Chrome extension.
- **Explainable scoring:** a per-rule weight table with the running score, and the AI second opinion with checked quotes.
- **False-positive review:** feedback dialog, then the reviewer queue with accept, reject and reopen, plus per-rule statistics.
- **Privacy:** message text, images and plain IP addresses are never stored. **Delete my data** removes this device's reports and feedback.

---

## Known limits

- **Not deployed yet.** Everything runs locally against Supabase; the Render (backend) and frontend deploys are still to do.
- **Screenshot OCR is slow:** Gemini takes about 7–8 s per screenshot. If it times out, the answer is `not_sure`, never a wrong "safe".
- **Hindi voice on desktop:** many Windows and Mac computers have no Hindi voice installed, so read-aloud falls back to English and says so. In Chrome, dictation audio is processed by Google.
- **Abuse limits:** device IDs and forwarded IP headers can be faked by a determined attacker. The anti-abuse rules raise the cost of fake reports; they don't make them impossible.
- **Some messages score lower than they should.** A Hindi electricity SMS with no sender scores *suspicious* (48), not *scam*; with the mobile-number sender it's 71. The app asks "Who sent it?" for this reason.
- **The extension can't check images** from the right-click menu, and there's no Firefox build yet.
- **Hindi text review:** new Hindi strings (marked `HI-CHECK` in `frontend/src/lib/strings.ts`) still need a native speaker's check.

---

## Future scope

Ideas we have not built yet (the running list is in [`docs/future-scope.md`](docs/future-scope.md)):

- **One case from several inputs:** link an SMS, a QR code and a collect request into one verdict ("these are one scam").
- **Instant offline pre-score** in the browser from the cached `/pack` rules.
- **Family Shield:** alert a family member through a pairing code.
- **Scam waves on the dashboard:** group reports with the same red flags and timing.
- **`/eval` accuracy page** that shows the test-set results live.
- **Report helper** for cybercrime.gov.in and the 1930 helpline (a static guide with a ready-to-copy summary).
- **Reviewer "confirmed" status** for scam targets.
- **Link checks:** Google Safe Browsing and domain age (RDAP) for links in messages; follow short-link redirects safely.
- **Bharat QR (EMVCo `000201…`) parsing**, and parsing `upi://` links written inside SMS or screenshot text.
- **Deeper credit-SMS checks** for each bank's format.
- **On-device speech-to-text** and a Hindi voice-pack hint on desktops.
- **Extension:** image checks from the right-click menu and a Firefox build.
- **Faster screenshot OCR:** a smaller image, or on-device OCR first.
- **More Indian languages**, each checked by a native speaker.
- An FAQ page and optional accounts.

---

## Project layout

```
backend/
  main.py                 FastAPI app, CORS, routers, startup (create tables, seed)
  app/
    config.py             settings from .env
    db.py models.py       database engine, tables, RLS
    ai.py                 Gemini: screenshot OCR and second opinion
    engine/               rules engine: normalize, upi, qr, rules, scoring (no database)
    data/*.json           rules, keywords, Hindi + English templates, PSP handles, sender IDs
    routers/              check, reports, dashboard, feedback/review, meta
    services/             community reports, feedback
  tests/                  pytest suites + labelled messages (tests/data/*.jsonl)
frontend/
  src/app/                pages: /, /live, /report, /privacy, /review, /share, /lab; manifest.ts
  src/components/         check form, result card, dialogs, header
  src/lib/                API client, Hindi + English strings, preferences, voice
  public/sw.js            service worker for the share target
extension/                Chrome MV3 extension
docs/                     backend plan, API contract, privacy, future scope, slides
conversation.md           team log of changes
```

---

## More docs

- [`docs/contract.md`](docs/contract.md): every API request and response
- [`docs/privacy.md`](docs/privacy.md): what is stored, for how long, and what goes to Google
- [`docs/BACKEND-PLAN.md`](docs/BACKEND-PLAN.md): the build plan and design decisions
- [`docs/future-scope.md`](docs/future-scope.md): ideas not built yet
- [`extension/README.md`](extension/README.md): the browser extension

Made by **ProjectArok**: Mohammad Arsh and Shlok Verma.
