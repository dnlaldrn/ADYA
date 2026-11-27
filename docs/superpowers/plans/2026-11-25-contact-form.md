# Contact Form (EmailJS) and Centered Header Dialogs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Center the header's Contact and LPA alerts dialogs, and give the Contact dialog a form that emails inquiries to the owner through EmailJS.

**Architecture:** One CSS line restores modal centering that Tailwind's preflight removed. A new `ContactForm.jsx`, built like `EmailAlerts.jsx`, POSTs to the EmailJS REST endpoint with `fetch` (no dependency), reading three public `VITE_EMAILJS_*` IDs. The header dialog renders it on the Contact page.

**Tech Stack:** React 19, Vite 8 env vars, plain CSS in `src/resident/resident.css`, Playwright (installed Chrome).

**Spec:** `docs/superpowers/specs/2026-11-25-contact-form-design.md`

## Global Constraints

- No new npm dependency. EmailJS is one `fetch` to `https://api.emailjs.com/api/v1.0/email/send`.
- Request body: `{ service_id, template_id, user_id, template_params: { message, reply_to, language } }`; `user_id` is the public key. `response.ok` means sent.
- Env names: `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID`, `VITE_EMAILJS_PUBLIC_KEY`.
- Message: required, `maxLength={2000}`. Email: optional, `type="email"`, `autoComplete="email"`.
- English and Filipino, following the `language` prop (`"fil"` → Filipino, anything else → English).
- Never log or store the message or the sender's email. A missing config, an EmailJS error or a network failure only shows the failure line; nothing throws.
- No commit steps: the user makes all commits. Report the changed files instead.
- Port 5173 must be free before running Playwright (`reuseExistingServer: false`); stop any `npm run dev` first.

## Review Focus

1. Clicking **Send message** and then pressing Enter in the email field while the first send is in flight: exactly one request.
2. A message of only spaces: nothing sent; the status says "Write your message first."
3. Network failure (request aborted, not an HTTP error): "Couldn't send. Try again later." and the typed text stays.
4. No email entered: the request still goes out with `reply_to: ""`.
5. Filipino selected: Filipino copy throughout and `language: "fil"` in the request.

Each has a test in Task 2.

---

### Task 1: Center the header information dialogs

**Files:**
- Modify: `src/resident/resident.css` (rule `.header-information-dialog`, around line 332)
- Test: `tests/header-dialogs.spec.mjs` (create)

**Interfaces:**
- Consumes: nothing.
- Produces: `.header-information-dialog` is centered for every page (About, Contact, LPA alerts, Hotlines).

- [ ] **Step 1: Write the failing test** in `tests/header-dialogs.spec.mjs`

```js
import { test, expect } from '@playwright/test';
import { installBasemapFixture } from './helpers/map-fixtures.mjs';

test.beforeEach(async ({ page }) => { await installBasemapFixture(page); });

for (const [button, title] of [['Contact', 'Contact'], ['LPA alerts', 'LPA email alerts']]) {
  test(`${button} dialog opens centered`, async ({ page }) => {
    await page.goto('/?demo');
    await page.getByRole('button', { name: button, exact: true }).click();
    const box = await page.getByRole('dialog', { name: title }).boundingBox();
    const { width, height } = page.viewportSize();
    expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThanOrEqual(1);
  });
}
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/header-dialogs.spec.mjs`
Expected: 2 failed (the dialogs sit at x 0, y 0).

- [ ] **Step 3: Add `margin: auto;` to `.header-information-dialog`** in `src/resident/resident.css`, with a one-line comment: Tailwind preflight zeroes margins, which removes a modal dialog's default centering.

- [ ] **Step 4: Run the new test and the existing alert tests**

Run: `npx playwright test tests/header-dialogs.spec.mjs tests/email-alerts.spec.mjs tests/hotlines.spec.mjs`
Expected: all pass.

- [ ] **Step 5: No commit.** Report `src/resident/resident.css` and `tests/header-dialogs.spec.mjs` as changed.

---

### Task 2: Contact form through EmailJS

**Files:**
- Create: `src/resident/ContactForm.jsx`
- Modify: `src/resident/ResidentAssessment.jsx` (dialog body, after the `informationPage === "about"` line, around line 191)
- Modify: `src/resident/resident.css` (the `.email-alerts` rules, around lines 3492–3532)
- Modify: `playwright.config.mjs` (`webServer`)
- Modify: `.env.example` (after the LPA email alerts block)
- Modify: `docs/setup/run-locally.md` (new section before `## Stop`; read the current file first, it may have changed)
- Test: `tests/contact.spec.mjs` (create)

**Interfaces:**
- Consumes: Task 1's centered `.header-information-dialog` (nothing to call).
- Produces: `export default function ContactForm({ language }: { language: string })`, root element `<div className="contact-form">`, status element `<p className="contact-form-status" role="status" aria-live="polite">` with the extra class `is-error` for failures.

- [ ] **Step 1: Give the test server fake EmailJS IDs.** In `playwright.config.mjs`, add to `webServer`:
  `env: { VITE_EMAILJS_SERVICE_ID: 'service_test', VITE_EMAILJS_TEMPLATE_ID: 'template_test', VITE_EMAILJS_PUBLIC_KEY: 'public_test' }`.
  Vite gives existing process env priority over `.env`, so tests never use the owner's real IDs.

- [ ] **Step 2: Write the failing tests** in `tests/contact.spec.mjs`

Shared setup:

```js
import { test, expect } from '@playwright/test';
import { installBasemapFixture } from './helpers/map-fixtures.mjs';
import { selectHeaderLanguage } from './helpers/header.mjs';

const SEND = 'https://api.emailjs.com/api/v1.0/email/send';
test.beforeEach(async ({ page }) => { await installBasemapFixture(page); });

async function openContact(page, button = 'Contact') {
  await page.goto('/?demo');
  await page.getByRole('button', { name: button, exact: true }).click();
  return page.getByRole('dialog', { name: button });
}
```

Tests and their assertions:

- `sends the inquiry to EmailJS`: route `SEND` → capture `postDataJSON()`, fulfill `{ status: 200, body: 'OK' }`. Fill **Your email (optional, so we can reply)** with `juan@example.com` and **Message** with `May baha ba sa Lipa?`, click **Send message**. Expect the body `toEqual({ service_id: 'service_test', template_id: 'template_test', user_id: 'public_test', template_params: { message: 'May baha ba sa Lipa?', reply_to: 'juan@example.com', language: 'en' } })`, `Sent. Thank you!` visible, both fields `toHaveValue('')`.
- `no email sends an empty reply_to`: message only → `template_params.reply_to === ''`, `Sent. Thank you!` visible.
- `EmailJS refusal keeps the text`: fulfill `{ status: 400, body: 'The template ID is invalid' }` → `Couldn't send. Try again later.` visible, message field still `May baha ba sa Lipa?`.
- `network failure keeps the text`: `route.abort()` → same failure line, text kept.
- `offline sends nothing`: count requests to `SEND`; `await page.context().setOffline(true)` after opening the dialog; fill and click → `You're offline. Connect to send your message.` visible, count `0`, text kept.
- `blank message sends nothing`: message `'   '` → `Write your message first.` visible, request count `0`.
- `one request while sending`: route `SEND` holds the response until a test-controlled promise resolves. Click **Send message**, expect the button `toBeDisabled()`, focus the email field and press `Enter`, then release the response. Expect `Sent. Thank you!` and request count `1`.
- `Filipino`: without `openContact` (it reloads the page): `page.goto('/?demo')`, `selectHeaderLanguage(page, 'Filipino')`, click the **Kontak** button, use `getByRole('dialog', { name: 'Kontak' })`, fill **Mensahe**, click **Ipadala ang mensahe** → `template_params.language === 'fil'`, `Naipadala na. Salamat!` visible.

- [ ] **Step 3: Run them to verify they fail**

Run: `npx playwright test tests/contact.spec.mjs`
Expected: 8 failed (no form in the Contact dialog).

- [ ] **Step 4: Implement `src/resident/ContactForm.jsx`**

Structure as `EmailAlerts.jsx`: a `copy` object, a module-level send helper, `useState` for `email`, `message`, `busy` and `status` (`null` or a copy key). Exact copy (the spec fixes the English; the Filipino matches the tone of `EmailAlerts.jsx`):

```js
const copy = {
  en: {
    intro: "Questions or feedback about ADYA? Send us a message.",
    email: "Your email (optional, so we can reply)",
    message: "Message",
    send: "Send message",
    sending: "Sending…",
    sent: "Sent. Thank you!",
    offline: "You're offline. Connect to send your message.",
    failed: "Couldn't send. Try again later.",
    empty: "Write your message first.",
  },
  fil: {
    intro: "May tanong o puna tungkol sa ADYA? Padalhan kami ng mensahe.",
    email: "Iyong email (opsyonal, para makasagot kami)",
    message: "Mensahe",
    send: "Ipadala ang mensahe",
    sending: "Ipinapadala…",
    sent: "Naipadala na. Salamat!",
    offline: "Offline ka. Kumonekta para maipadala ang mensahe.",
    failed: "Hindi naipadala. Subukan ulit mamaya.",
    empty: "Isulat muna ang iyong mensahe.",
  },
};
```

- `async function sendInquiry(templateParams): Promise<boolean>`: returns `false` without fetching when any of the three `import.meta.env.VITE_EMAILJS_*` values is missing; otherwise POSTs the Global Constraints body with `content-type: application/json` and returns `response.ok`; returns `false` when `fetch` throws.
- Submit handler, in order: `preventDefault`; ignore if `busy`; `message.trim()` empty → status `empty`; `navigator.onLine === false` → status `offline`; else status `sending`, `busy` true, `await sendInquiry({ message: message.trim(), reply_to: email.trim(), language: language === "fil" ? "fil" : "en" })`, then on success clear both fields and set `sent`, otherwise set `failed`; `busy` false.
- Markup: `<p>{t.intro}</p>`, one `<form>` holding the two `<label>`-wrapped fields (textarea `rows={5}`, `required`, `maxLength={2000}`) and `<button type="submit" disabled={busy}>`. The status `<p>` has `is-error` for `offline`, `failed` and `empty`.

- [ ] **Step 5: Render it.** In `src/resident/ResidentAssessment.jsx`, import `ContactForm` from `./ContactForm` and add `{informationPage === "contact" && <ContactForm language={language} />}` beside the About and alerts lines.

- [ ] **Step 6: Share the alert form styles.** In `src/resident/resident.css`, add the contact selectors to the existing rules: `.header-information-dialog .contact-form form` to the grid form rule; `.contact-form label` to the label rule; `.contact-form input, .contact-form textarea` to the `input:not([type="radio"])` rule; `.contact-form button:disabled`; `.contact-form-status` and `.contact-form-status.is-error` to the two status rules. Add one rule for `.contact-form textarea { padding: 10px; font: inherit; font-size: 16px; resize: vertical; }`. The 16px stops iOS zooming on focus.

- [ ] **Step 7: Run the tests and lint**

Run: `npx playwright test tests/contact.spec.mjs tests/header-dialogs.spec.mjs tests/email-alerts.spec.mjs` then `npx eslint src/resident/ContactForm.jsx src/resident/ResidentAssessment.jsx`
Expected: all tests pass; `ESLint: No issues found`.

- [ ] **Step 8: Document the setup.**
  - `.env.example`, after the LPA block:
    ```
    # Contact form (EmailJS free plan: 200 emails/month). Public by design: these ship to the browser.
    # VITE_EMAILJS_SERVICE_ID=
    # VITE_EMAILJS_TEMPLATE_ID=
    # VITE_EMAILJS_PUBLIC_KEY=
    ```
  - `docs/setup/run-locally.md`, a `## Contact form (EmailJS)` section before `## Stop`, covering: free account at emailjs.com; **Email Services** → add Gmail; **Email Templates** → new template with To = the owner's Gmail, Subject `ADYA inquiry`, body containing `{{message}}`, `{{reply_to}}` and `{{language}}`, Reply To = `{{reply_to}}`; the three IDs (service ID, template ID, **Account → Public Key**) into `.env`; restart Vite. Then the limits: 200 a month, extra messages dropped not billed; the domain allowlist needs a paid plan; the key is visible in the page by design. Finally: send one test message and check that Reply goes to the sender; if not, the address is in the email body.

- [ ] **Step 9: No commit.** Report every file changed in this task.
