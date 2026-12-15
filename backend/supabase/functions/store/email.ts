// Creator monthly statement email: the branded "your payout was sent" message, and sending it
// through Resend (https://resend.com). The API key, From and Reply-To live in store.settings and are
// set on the admin Settings tab. Nothing here sends on its own: the admin's "Email paid creators"
// button is the only caller of sendEmail.

export interface StatementLine { name: string; units: number; gross: number; refunds: number; refunded: number }
export interface Statement {
  id: string;
  period: string; // YYYY-MM-DD, first of the month
  creatorName: string;
  units: number;
  refunds: number;
  gross: number;
  appleFee: number;
  applePct: number;
  net: number;
  share: number;
  amount: number;
  payoutMethod: string;
  payoutDetails: string;
  paidAt: Date | null;
  reference: string | null;
  lines: StatementLine[];
}

const SITE = "https://gymcrushtraining.com";
const C = {
  page: "#0A1417", card: "#092128", soft: "#0B2F39", line: "#1A3640", text: "#FFFFFF", muted: "#93A4AA",
  accent: "#8BE3FA", onAccent: "#062029", success: "#4ADE80",
};
const FONT = `-apple-system,BlinkMacSystemFont,'SF Pro Text','Helvetica Neue',Helvetica,Arial,sans-serif`;

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const usd = (n: number) => (n < 0 ? "−" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n: number) => `${Number(n.toFixed(2))}%`;
export const monthName = (period: string) =>
  new Date(`${period.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const day = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" });

/** "PayPal (j•••@gmail.com)": enough for the creator to recognise the account, not the whole thing. */
export function payoutTo(method: string, details: string) {
  const m = method.trim() || "your payout method";
  const d = details.trim();
  if (!d) return { method: m, masked: "" };
  let masked = d;
  const email = d.match(/^([^@\s]+)@([^@\s]+\.[^@\s]+)$/);
  if (email) masked = `${email[1][0]}•••@${email[2]}`;
  else if (/^\+?[\d\s().-]{7,}$/.test(d)) masked = `•••${d.replace(/\D/g, "").slice(-4)}`; // phone, account number
  else if (/\d{6,}/.test(d)) masked = d.replace(/\d(?=\d{4})/g, "•");
  return { method: m, masked };
}

export function statementEmail(s: Statement) {
  const month = monthName(s.period);
  const to = payoutTo(s.payoutMethod, s.payoutDetails);
  const paid = s.paidAt ? day(s.paidAt) : day(new Date());
  const subject = `Your ${month} Gym Crush payout: ${usd(s.amount)} sent`;
  const via = to.masked ? `${esc(to.method)} (${esc(to.masked)})` : esc(to.method);

  const row = (label: string, value: string, opts: { strong?: boolean; muted?: boolean; top?: boolean } = {}) => `
    <tr>
      <td style="padding:10px 0;${opts.top ? `border-top:1px solid ${C.line};` : ""}font:${opts.strong ? 700 : 400} 15px/1.4 ${FONT};color:${opts.muted ? C.muted : C.text};">${label}</td>
      <td align="right" style="padding:10px 0;${opts.top ? `border-top:1px solid ${C.line};` : ""}font:${opts.strong ? 700 : 400} 15px/1.4 ${FONT};color:${opts.muted ? C.muted : C.text};font-variant-numeric:tabular-nums;white-space:nowrap;">${value}</td>
    </tr>`;

  const programs = s.lines.length
    ? s.lines.map((l) => `
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid ${C.line};font:400 15px/1.4 ${FONT};color:${C.text};">${esc(l.name)}${l.refunds ? `<br><span style="font-size:13px;color:${C.muted};">${l.refunds} refunded (${usd(-l.refunded)})</span>` : ""}</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid ${C.line};font:400 15px/1.4 ${FONT};color:${C.muted};white-space:nowrap;">${l.units} sold</td>
        <td align="right" style="padding:9px 0 9px 16px;border-bottom:1px solid ${C.line};font:600 15px/1.4 ${FONT};color:${C.text};font-variant-numeric:tabular-nums;white-space:nowrap;">${usd(l.gross)}</td>
      </tr>`).join("")
    : `<tr><td style="padding:9px 0;font:400 15px/1.4 ${FONT};color:${C.muted};">No program sales this month.</td></tr>`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">
<title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(`${usd(s.amount)} for ${month} was sent to your ${to.method}. Here's your statement.`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
    <tr><td style="padding:0 4px 20px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td><img src="${SITE}/assets/app-icon.png" width="40" height="40" alt="" style="display:block;border-radius:10px;"></td>
        <td style="padding-left:12px;font:700 14px/1 ${FONT};letter-spacing:2px;color:${C.text};">GYM CRUSH <span style="color:${C.muted};font-weight:600;">&nbsp;·&nbsp; CREATOR STATEMENT</span></td>
      </tr></table>
    </td></tr>

    <tr><td style="background:${C.card};background-image:linear-gradient(180deg,#0D708C 0,${C.card} 220px);border-radius:24px;padding:32px 28px;">
      <p style="margin:0 0 6px;font:600 13px/1 ${FONT};letter-spacing:1.5px;text-transform:uppercase;color:${C.accent};">${esc(month)}</p>
      <h1 style="margin:0 0 18px;font:700 26px/1.25 ${FONT};color:${C.text};">Hi ${esc(s.creatorName.split(/\s+/)[0])}, your payout has been sent.</h1>
      <p style="margin:0;font:700 44px/1.1 ${FONT};letter-spacing:-1px;color:${C.text};font-variant-numeric:tabular-nums;">${usd(s.amount)}</p>
      <p style="margin:12px 0 0;"><span style="display:inline-block;padding:6px 12px;border-radius:999px;background:${C.soft};font:700 13px/1 ${FONT};color:${C.success};">&#10003;&nbsp; Payment completed</span></p>
      <p style="margin:18px 0 0;font:400 16px/1.55 ${FONT};color:${C.text};">We sent your ${esc(month)} earnings through ${via} on ${esc(paid)}.${s.reference ? ` Reference: <span style="color:${C.accent};">${esc(s.reference)}</span>.` : ""} It can take a little while to show up, depending on ${esc(to.method)}.</p>
    </td></tr>

    <tr><td style="height:16px;"></td></tr>
    <tr><td style="background:${C.card};border-radius:24px;padding:24px 28px;">
      <h2 style="margin:0 0 6px;font:700 17px/1.3 ${FONT};color:${C.text};">Your programs</h2>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${programs}</table>
    </td></tr>

    <tr><td style="height:16px;"></td></tr>
    <tr><td style="background:${C.card};border-radius:24px;padding:24px 28px;">
      <h2 style="margin:0 0 6px;font:700 17px/1.3 ${FONT};color:${C.text};">How it adds up</h2>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${row(`Total sales <span style="color:${C.muted};">(${s.units} sold${s.refunds ? `, ${s.refunds} refunded` : ""})</span>`, usd(s.gross))}
        ${row(`Apple's App Store fee (${pct(s.applePct)})`, usd(-s.appleFee), { muted: true })}
        ${row("Net proceeds", usd(s.net), { top: true })}
        ${row("Your commission", pct(s.share))}
        ${row("Your payout", `<span style="color:${C.accent};">${usd(s.amount)}</span>`, { strong: true, top: true })}
      </table>
    </td></tr>

    <tr><td style="padding:24px 4px 0;font:400 13px/1.6 ${FONT};color:${C.muted};">
      Total sales are App Store purchases of your programs in ${esc(month)}, less refunds made that month. Your commission is your share of what's left after Apple's fee.
      Questions about this statement? Just reply to this email.<br><br>
      <a href="${SITE}" style="color:${C.accent};text-decoration:none;">gymcrushtraining.com</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;

  const text = [
    `GYM CRUSH · CREATOR STATEMENT · ${month}`,
    "",
    `Hi ${s.creatorName.split(/\s+/)[0]}, your payout has been sent.`,
    "",
    `Payout: ${usd(s.amount)} (payment completed)`,
    `Sent through ${to.method}${to.masked ? ` (${to.masked})` : ""} on ${paid}.${s.reference ? ` Reference: ${s.reference}.` : ""}`,
    "",
    "Your programs",
    ...(s.lines.length ? s.lines.map((l) => `  ${l.name}: ${l.units} sold, ${usd(l.gross)}${l.refunds ? ` (${l.refunds} refunded)` : ""}`) : ["  No program sales this month."]),
    "",
    `Total sales (${s.units} sold${s.refunds ? `, ${s.refunds} refunded` : ""}): ${usd(s.gross)}`,
    `Apple's App Store fee (${pct(s.applePct)}): ${usd(-s.appleFee)}`,
    `Net proceeds: ${usd(s.net)}`,
    `Your commission: ${pct(s.share)}`,
    `Your payout: ${usd(s.amount)}`,
    "",
    "Questions about this statement? Just reply to this email.",
    SITE,
  ].join("\n");

  return { subject, html, text };
}

export class EmailError extends Error {}

/** Sends through Resend. idempotencyKey stops a double click from sending twice (Resend keeps it 24 h). */
export async function sendEmail(apiKey: string, msg: { from: string; to: string; replyTo?: string | null; subject: string; html: string; text: string }, idempotencyKey: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({
      from: msg.from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text,
      ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new EmailError(body?.message || `Email service error ${res.status}`);
  return body?.id as string | undefined;
}
