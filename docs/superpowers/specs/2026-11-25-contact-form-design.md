# Contact form (EmailJS) and centered header dialogs

Short design: small change. Date: 2026-11-25.

## Intent

The header's **Contact** tab opens a dialog that has only a title and Close button. Residents should be able to
send a question or feedback from it, and the owner should get it in their Gmail inbox, replying when the sender
left an address. Separately, the **Contact** and **LPA alerts** dialogs open stuck to the top-left corner; they
should open centered like **About** and **Hotlines**.

## Goals

- Contact dialog has a form: **Your email (optional, so we can reply)** and **Message** (required), a
  **Send message** button and one status line under it.
- Each inquiry arrives in the owner's inbox through EmailJS, with the sender's email as Reply-To when given.
- English and Filipino, following the app's language switch.
- Contact and LPA alerts dialogs open centered.

## Non-goals

Name or subject fields, attachments, storing inquiries, an auto-reply to the sender, a server route, reCAPTCHA.

## Anti-goals

- The form must never break or block the app when EmailJS is down, unconfigured or over quota.
- Never log or store the message or the sender's email in the app.
- No new npm dependency for a single request.

## Constraints

- EmailJS free plan: 200 emails a month (extra requests are dropped, not billed), 2 templates, 1 request per
  second. The domain allowlist is paid-only (from $9/month), so on the free plan anyone who reads the page source
  can use the public key to send through the account; the monthly cap is the only limit.
- The public key, service ID and template ID are public by design (they ship to the browser).
- The app works offline (PWA); sending needs a connection.
- No CSP restricts `connect-src`; the service worker only handles same-origin GET, so a POST to
  `api.emailjs.com` passes through untouched.

## Approaches

| | How | Trade-off |
|---|---|---|
| **A. EmailJS from the browser (picked)** | The form POSTs to EmailJS, which emails the owner | Works wherever the site is hosted, including a static deploy with no API. Public key is visible; free plan can't restrict it to the site's domain. |
| B. Own API + existing Brevo | Form POSTs to a new `/api/contact`; the API sends through Brevo | Key stays private, server-side rate limiting, no new account. Only works where the API runs (local demo today) and shares Brevo's 300/day with LPA alerts. |

The owner picked **A**: it is what they asked for and keeps working without the API.

## Design

**Component.** `src/resident/ContactForm.jsx`, built like `EmailAlerts.jsx`: a `copy` object with `en`/`fil`
strings, a small async send helper, `busy` and status state, and a status `<p role="status" aria-live="polite">`.
The header dialog in `ResidentAssessment.jsx` renders it for `informationPage === "contact"`.

**Fields.** `<input type="email" autoComplete="email">` (optional) and `<textarea required maxLength={2000}>`.
The browser checks the email format and the required message. Intro line above the fields:
"Questions or feedback about ADYA? Send us a message." / Filipino equivalent.

**Sending.** `fetch("https://api.emailjs.com/api/v1.0/email/send", { method: "POST", headers: JSON, body })` with
body `{ service_id, template_id, user_id: publicKey, template_params: { message, reply_to, language } }`.
`response.ok` means sent. IDs come from `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID` and
`VITE_EMAILJS_PUBLIC_KEY`.

**Status line** (English; Filipino alongside):

| When | Says | Then |
|---|---|---|
| Sending | "Sending…" | button disabled |
| 200 | "Sent. Thank you!" | both fields cleared |
| Offline (`navigator.onLine === false`) | "You're offline. Connect to send your message." | nothing sent, fields kept |
| Any other failure, or IDs missing | "Couldn't send. Try again later." | fields kept |

**Centering.** Add `margin: auto` to `.header-information-dialog` in `src/resident/resident.css`. Tailwind's
preflight sets `margin: 0` on every element, which removes the browser's default centering of a modal dialog;
`.header-hotlines-dialog` already adds it back, which is why About and Hotlines are centered.

**Styles.** Reuse the LPA alert form's styles by adding the contact form's class to those selectors in
`resident.css`, plus `textarea` (same border, radius, padding, 16px font so iOS doesn't zoom).

**Config and docs.** Commented `VITE_EMAILJS_*` lines in `.env.example`. A short "Contact form" section in
`docs/setup/run-locally.md` covering EmailJS setup: free account, connect Gmail as an email service, one template
with **To** = owner's Gmail, **Subject** "ADYA inquiry", body containing `{{message}}`, `{{reply_to}}` and
`{{language}}`, **Reply To** = `{{reply_to}}`, then copy the three IDs into `.env` and restart Vite.

**Tests.** A Playwright spec that intercepts `https://api.emailjs.com/**`: checks the sent `template_params`,
"Sent. Thank you!" and cleared fields, the failure line on a 4xx, and that the Contact and LPA alerts dialogs are
horizontally centered in the viewport.

## Left to the builder

- How the test run supplies the three `VITE_EMAILJS_*` values (e.g. the Playwright web server's env).
- Exact Filipino wording, matching the tone of `EmailAlerts.jsx`.

## To confirm with a real send

Whether EmailJS accepts `{{reply_to}}` in the template's **Reply To** field. Its docs don't say. If it doesn't,
the sender's address is still in the email body.
