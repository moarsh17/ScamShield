# API contract · PS-3 UPI Scam Shield

Source of truth for request/response shapes: `backend/app/schemas.py`. Live, clickable version: `GET /docs` on the running backend.
This file follows `docs/BACKEND-PLAN.md` section 7. **Differences from the plan are marked _(changed)_ or _(added)_.**

Base URL (local): `http://localhost:8000` · Live URL: _not deployed yet_.

## Conventions

- Errors are always `{ "detail": "Readable message" }` with a 4xx/5xx status. Validation errors (422) are one readable string, e.g. `"text: Text is empty."`, never a list.
- Endpoints marked **device** need `X-Device-Id: <uuid v4>` (made once per browser with `crypto.randomUUID()`, kept in localStorage). Missing or not a UUID → `400`.
- Times are ISO 8601 in IST (`+05:30`). "Today" = since midnight IST.
- CORS: origins from `CORS_ORIGINS`; allowed headers `Content-Type`, `X-Device-Id`, `If-None-Match`; `ETag` is exposed.

## GET /health
```json
{ "status": "ok", "db": "ok", "mock_ai": false, "pack_version": "a1b2c3d4", "app_name": "Scam Shield" }
```
`db: "error"` (still 200) if the DB is unreachable.

## GET /samples
6 demo inputs (ids: `meena-electricity`, `refund-qr`, `kyc-collect`, `mistaken-credit`, `real-bank-sms`, `injection`).
```json
{ "id": "refund-qr", "title": "\"Scan to receive refund\" QR", "description": "…", "kind": "qr",
  "payload": { "context_text": "Scan this QR to receive your electricity refund of Rs 4999" },
  "image_url": "/samples/refund-qr.png", "expected": { "verdict": "scam", "scam_type": "refund_scan" } }
```
- `kind: "text" | "upi"` → send `payload` as-is to `POST /check`.
- `kind: "qr"` → fetch `image_url` and send it to `POST /check/image` with `kind=qr` and `context_text` from `payload`.
- `expected.scam_type` may be `null` (only the verdict is promised).

## GET /samples/{name}.png
Sample images. _(added)_ Besides `refund-qr.png`: `merchant-qr.png` (a normal shop QR → low_risk), `no-qr.png` (photo without a QR → not_sure), `kyc-screenshot.png` (SMS-like screenshot for testing OCR).

## POST /demo/reset
Deletes reports, targets, check_events; reloads the seed. `{ "status": "reset" }`. `403` unless `ALLOW_DEMO_RESET=1`.

## POST /check (target < 1 s)
Body — one of three shapes, chosen by `kind`:
```json
{ "kind": "text", "text": "Your KYC is expired…", "sender": "VM-SBIINB", "channel": "sms" }
{ "kind": "upi", "upi_id": "sbi-kyc-update@ybl", "amount": 4999, "note": "KYC refund", "request_type": "collect" }
{ "kind": "qr_text", "qr_text": "upi://pay?pa=…", "context_text": "Scan to receive refund" }
```
- `text`: 1–5,000 chars after trimming. `sender` ≤ 64 chars, optional. `channel`: `sms | whatsapp | call | qr | collect | other`, optional.
- `upi_id` must contain `@` and look like a UPI ID. `amount` 0–1,00,00,000 optional. `note` ≤ 200 optional. `request_type`: `collect` (someone asks me for money) or `pay` (default).
- `qr_text`: 1–2,000 chars. `context_text` ≤ 5,000, optional.
- Errors: `422` empty / too long / unknown `kind` / bad UPI ID.

**Response 200 — CheckResult**
```json
{
  "check_id": "uuid",
  "score": 96, "verdict": "scam", "confidence": "high",
  "scam_type": { "id": "refund_scan", "en": "…", "hi": "…" },
  "flags": [ { "id": "qr_debit_claims_credit", "severity": "critical", "weight": 0.7,
               "evidence": "upi://pay … am=4999 · \"receive your electricity\"", "en": "…", "hi": "…" } ],
  "action": { "en": "…", "hi": "…" },
  "explanation": { "en": "…", "hi": "…" },
  "upi": { "scheme": "pay", "payee_vpa": "…", "payee_name": "SBI Refund", "payee_name_verified": false,
           "amount": 4999.0, "currency": "INR", "note": "Refund", "merchant_code": null, "is_merchant": false,
           "psp": { "handle": "ybl", "app": "PhonePe", "known": true } },
  "targets": [ { "type": "upi_id", "value": "sbi-kyc-update@ybl", "community_status": "community", "reports": 10 } ],
  "extracted": { "qr_text": null, "ocr_text": null },
  "timing_ms": { "engine": 0.9, "ocr": null, "total": 3.4 },
  "pack_version": "a1b2c3d4"
}
```
- `verdict`: `scam` (≥ 70) · `suspicious` (40–69) · `low_risk` (< 40) · `not_sure` (input couldn't be read: never show it as safe). `confidence`: `high | medium | low`.
- `flags` sorted by weight, highest first. `severity`: `critical | high | medium | low | info`. `info` flags have weight 0 and only explain.
- `scam_type.id`: `fake_kyc | bill_disconnection | refund_scan | prize_lottery | mistaken_credit | otp_remote_access | impersonation | family_impersonation | none` _(family_impersonation added)_.
- `upi`: filled for a parsed `upi://` QR. _(changed)_ Also filled for `kind: "upi"` (scheme = `pay`/`collect`, `payee_name: null`), so the UI can show the app behind the handle. `null` otherwise.
- `targets`: UPI IDs, phones, sender header, links found in the input, with community status `none | seen | community | confirmed`. Use these to pre-fill a report. Masked phone numbers (`98XXXXXX21`) are not targets.
- `timing_ms` values are floats (ms, 2 decimals) _(changed: plan showed ints)_. `ocr` is an int or `null`.
- Nothing from the check is stored except an anonymous `check_events` row.

### Flag ids
Scoring flags: `urgency`, `threat_block`, `kyc_request`, `kyc_with_link` _(added)_, `receive_by_scan`, `qr_debit_claims_credit`, `mandate_qr`, `collect_from_org`, `lookalike_handle`, `unknown_psp_handle`, `name_not_verified`, `org_but_personal`, `prefilled_amount_refund`, `sender_mobile_claims_org`, `sender_header_unknown`, `header_bank_mismatch`, `suspicious_link`, `otp_pin_request`, `remote_access_app`, `prize_words`, `advance_fee` _(added)_, `approve_request` _(added)_, `job_offer` _(added)_, `collect_request` _(added)_, `relation_claim` _(added)_, `mistaken_credit_return`, `fake_credit_format`, `community_reported`, `community_seen`.

Info flags (weight 0): `qr_unreadable`, `ocr_failed`, `too_short` _(added)_, `qr_invalid_upi` _(added)_, `bharat_qr` — these five force `not_sure`; `qr_website`, `qr_not_upi`, `qr_signed`, `qr_pays_out` _(added)_, `qr_pays_shop` _(added: merchant QRs)_, `allowlisted` _(first three added)_.

## POST /check/image
`multipart/form-data`: `file` (PNG/JPEG/WebP ≤ 5 MB), `kind` = `qr | screenshot`, optional `context_text` (≤ 5,000), optional `sender` (≤ 64).
- `qr`: OpenCV decode (retries on grayscale, resized and thresholded copies). No QR → `not_sure` + flag `qr_unreadable`, action "Couldn't read the QR. Retake the photo. Don't pay until you're sure."
- `screenshot`: Gemini OCR → text, plus a QR decode of the same image; then the same engine. _(added)_ If `sender` is empty and the first OCR line looks like a sender (`VM-SBIINB`, `+91 98…`), it is used as the sender. Nothing readable → `not_sure` + flag `ocr_failed`.
- Response: CheckResult with `extracted.qr_text` / `extracted.ocr_text` and `timing_ms.ocr` filled.
- Errors: `413` too big, `415` not an image / damaged image, `422` bad `kind` or missing file. AI failure never gives a 5xx.
- Real Gemini OCR took ~7 s in a local test (timeout `AI_TIMEOUT_SECONDS=8`). Show a spinner.

## POST /reports (device)
```json
{ "target_type": "upi_id", "target_value": "sbi-kyc-update@ybl", "scam_type": "refund_scan",
  "flags": ["qr_debit_claims_credit"], "channel": "qr", "consent": true }
```
- `target_type`: `upi_id | phone | sender_header | url`. `target_value` is normalised (UPI lower-case; phone → `+91XXXXXXXXXX`; header → `KYCUPD` without `VM-`/`-S`; URL → lower-case host + path, no scheme). Invalid for its type → `422`.
- `scam_type`: any scam type id above. `flags`: ≤ 40 ids. `channel` default `other`. `consent` must be `true`, else `422`.

**201**
```json
{ "report_id": "uuid", "counted": true, "reason": null,
  "target": { "type": "upi_id", "value": "sbi-kyc-update@ybl", "status": "community", "reports": 11,
              "distinct_devices": 11, "first_seen": "2026-12-13T10:55:46+05:30" } }
```
- `counted: false` + `reason`: `already_reported_from_this_device | same_network_today | allowlisted_official_id`.
- If nothing counted for that target yet (e.g. allowlisted), `target.status` is `"none"` and `reports` 0.
- Errors: `400` no device ID, `422`, `429` more than `REPORTS_PER_DEVICE_PER_HOUR` (10) reports in an hour.

## DELETE /me (device)
Deletes every report and every feedback from this device and recomputes the affected targets. `{ "deleted_reports": 3, "deleted_feedback": 1 }` _(changed: `deleted_feedback` added)_.

## POST /feedback (device) _(added)_
"This result is wrong", for the reviewer screen. Never the message itself: only what the result already said. `X-Device-Id` required.
```json
{
  "check_id": "uuid from the result",
  "kind": "false_positive | missed_scam",
  "reason": "known_sender | known_person | real_shop | expected | other   (false_positive)\n             lost_money | asked_pin_otp | fake_org | other              (missed_scam)",
  "input_kind": "text | upi | qr_text | qr_image | screenshot",
  "verdict": "suspicious", "score": 55, "scam_type": "fake_kyc",
  "flags": ["urgency", "kyc_request"],
  "ai_score": 61,
  "pack_version": "ac3c89e4",
  "target_type": "upi_id | sender_header | null",
  "target_value": "only if the user ticks the box",
  "consent": true
}
```
`201 { "feedback_id": "…", "duplicate": false }`. The same device + `check_id` again → `duplicate: true`, nothing new stored. 20 per device per hour (429). Phone numbers and links are never accepted as `target_type` (422). Feedback never changes any score.

## GET /review · PATCH /review/{id} (reviewer) _(added)_
Need the `X-Admin-Token` header = `ADMIN_TOKEN`. `503` when `ADMIN_TOKEN` is empty, `401` for a wrong token.
- `GET /review?status=open|accepted|rejected` → `{ summary: {open, accepted, rejected, false_positive, missed_scam}, flag_stats: [{flag, false_positive, missed_scam, accepted}], items: [ReviewItem…], current_pack_version }`. `flag_stats` leaves out rejected cases. Newest first, max 200 items.
- `PATCH /review/{id}` body `{ "status": "accepted" | "rejected" | "open", "note": "optional, ≤ 300" }` → the updated item.
- CORS now allows `PATCH` and the `X-Admin-Token` header.

## GET /dashboard (poll every 5 s)
```json
{
  "generated_at": "2026-12-16T11:42:05+05:30",
  "includes_sample_data": true,
  "totals": { "reports_today": 37, "checks_today": 214, "check_p95_ms": 18.0 },
  "top_scam_types": [ { "id": "fake_kyc", "en": "Fake KYC / account block", "hi": "नकली KYC / खाता बंद", "count": 14 } ],
  "new_targets_today": [
    { "type": "upi_id", "display": "kbc-lucky-draw@ybl", "masked": false, "status": "community", "reports": 3, "first_seen": "…" },
    { "type": "phone", "display": "+91 90•••••321", "masked": true, "status": "seen", "reports": 1, "first_seen": "…" }
  ],
  "recent_reports": [ { "at": "…", "scam_type": "refund_scan", "target_display": "sbi-kyc-update@ybl" } ]
}
```
- `top_scam_types`: counted reports from the **last 7 days**, top 6 _(the plan didn't fix the window)_.
- `new_targets_today`: first seen today (IST), up to 10, most recently active first. `recent_reports`: last 10 reports.
- Targets below `community` are masked. `check_p95_ms` is `null` when there were no checks today.
- Locally against Supabase it takes ~0.5 s (several small queries).

## GET /pack
Engine data for browser caching later. `ETag: "<version>"`; send `If-None-Match` → `304`.
```json
{ "version": "a1b2c3d4", "generated_at": "…", "rules": [ { "id": "urgency", "weight": 0.25, "severity": "medium" } ],
  "psp_handles": { "ybl": "PhonePe" }, "sender_headers": ["HDFCBK"], "allowlist": [],
  "reported_targets": [ { "type": "upi_id", "value": "sbi-kyc-update@ybl", "status": "community" } ] }
```

## POST /explain (Phase 3)
Body = same as `POST /check`. Runs the rules, then asks Gemini for extra flags.
```json
{ "score_before": 72, "score_after": 85, "verdict_before": "scam", "verdict_after": "scam",
  "ai_flags": [ { "id": "ai_pressure_tactic", "severity": "medium", "weight": 0.3, "evidence": "only 2 hours left", "en": "…", "hi": "…" } ],
  "explanation": { "en": "…", "hi": "…" }, "model": "gemini-3.5-flash-lite", "ai_status": "ok",
  "timing_ms": { "ai": 2140, "total": 2150.3 } }
```
- Each AI flag must quote text that appears word for word in the input (whitespace and case ignored), else it is dropped. Max 3. AI severity is `low | medium | high` only (weights 0.15 / 0.3 / 0.4) — never critical. Ids get an `ai_` prefix.
- Score can only go up. `verdict_before` / `verdict_after` _(added)_.
- AI down / timeout / no key → 200, `ai_flags: []`, same score, `ai_status: "unavailable"`. `MOCK_AI=1` → `ai_status: "mock"`.

## GET /debug/net-hash (temporary, hidden)
Only for plan task 2.8 (check Wi-Fi vs mobile data give different network hashes on the live URL). Returns 404 unless `ADMIN_TOKEN` is set and sent as `X-Admin-Token`. **Remove after that check.**
