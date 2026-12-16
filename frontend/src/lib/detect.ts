// Pick the /check kind from what the user typed, so they never choose it themselves.

export type Detected =
  | { kind: "qr_text"; qr_text: string; context_text?: string }
  | { kind: "upi"; upi_id: string }
  | { kind: "text"; text: string }
  | { kind: "empty" };

const UPI_LINK = /upi:\/\/[^\s]+/i;
// A UPI ID on its own: name@handle, no spaces, handle letters only (rules out e-mails like a@b.com).
const UPI_ID = /^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{1,63}$/i;

export function detectInput(input: string): Detected {
  const s = input.trim();
  if (!s) return { kind: "empty" };
  const link = s.match(UPI_LINK);
  if (link) {
    const rest = s.replace(link[0], "").trim();
    return { kind: "qr_text", qr_text: link[0], context_text: rest || undefined };
  }
  if (UPI_ID.test(s)) return { kind: "upi", upi_id: s };
  return { kind: "text", text: s };
}
