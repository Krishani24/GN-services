// ─── utils/email.js ──────────────────────────────────────────────────────────
// Sends transactional email through EmailJS (https://www.emailjs.com), using
// their REST API directly (not the emailjs-com browser SDK) since this runs
// server-side from Node, not a browser.
//
// EmailJS setup required (one-time, in the EmailJS dashboard):
//   1. Create an Email Service (Gmail/Outlook/SMTP) -> copy its Service ID.
//   2. Create an Email Template with these variable placeholders:
//        {{to_email}}  {{to_name}}  {{subject}}  {{message}}
//      -> copy its Template ID.
//   3. Account -> General -> copy your Public Key.
//   4. Account -> Security -> enable "Allow EmailJS API requests from
//      non-browser applications" and copy your Private Key. This step is
//      mandatory: EmailJS blocks server-to-server calls by default and this
//      call will fail with a 403 until it's turned on.
//   5. Put all four values into gn-system-backend/.env (see .env.example).
//
// Without all four settings, delivery fails and the caller must report it.

const Notification = require("../models/Notification.model");

const EMAILJS_ENDPOINT = "https://api.emailjs.com/api/v1.0/email/send";

const isEmailJsConfigured = () =>
  !!(
    process.env.EMAILJS_SERVICE_ID &&
    process.env.EMAILJS_TEMPLATE_ID &&
    process.env.EMAILJS_PUBLIC_KEY &&
    process.env.EMAILJS_PRIVATE_KEY
  );

async function sendViaEmailJs({ toEmail, toName, subject, message, passcode, time }) {
  const body = {
    service_id: process.env.EMAILJS_SERVICE_ID,
    template_id: process.env.EMAILJS_TEMPLATE_ID,
    user_id: process.env.EMAILJS_PUBLIC_KEY,
    accessToken: process.env.EMAILJS_PRIVATE_KEY,
    template_params: {
      to_email: toEmail,
      email: toEmail,
      to_name: toName || toEmail,
      subject,
      message,
      ...(passcode ? { passcode } : {}),
      ...(time ? { time } : {}),
    },
  };

  const response = await fetch(EMAILJS_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`EmailJS request failed (${response.status}): ${text || response.statusText}`);
  }
}

/**
 * Send a notification email and record the attempt (success or failure) in
 * the Notification collection. Never throws — a notification failure must
 * never take down the underlying request (e.g. booking an appointment
 * should still succeed even if the email bounces).
 */
async function sendNotificationEmail({
  toEmail,
  toName,
  subject,
  message,
  passcode,
  time,
  type,
  recipientUser,
  relatedType,
  relatedId,
}) {
  if (!toEmail) {
    console.warn(`[email] Skipped "${type}" notification: recipient has no email address`);
    return { success: false, reason: "no_recipient" };
  }

  let status = "sent";
  let error;

  try {
    if (isEmailJsConfigured()) {
      await sendViaEmailJs({ toEmail, toName, subject, message, passcode, time });
    } else {
      throw new Error("EmailJS is not configured");
    }
  } catch (err) {
    status = "failed";
    error = err.message;
    console.error(`[email] Failed to send "${type}" to ${toEmail}:`, err.message);
  }

  try {
    await Notification.create({
      recipientUser,
      recipientEmail: toEmail,
      type,
      subject,
      message: type === "registration_otp" ? "Verification code [redacted]" : message,
      relatedType,
      relatedId,
      status,
      error,
    });
  } catch (logErr) {
    // Logging the notification is best-effort too.
    console.error("[email] Failed to record notification log:", logErr.message);
  }

  return { success: status === "sent" };
}

module.exports = { sendNotificationEmail, isEmailJsConfigured };
