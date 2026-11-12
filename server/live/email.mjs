export function normalizeEmail(input) {
  if (typeof input !== 'string') return null;
  const email = input.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

const escapeHtml = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Brevo requires htmlContent, so the plain text is escaped, links made clickable, newlines kept.
export const toHtml = text => escapeHtml(text).replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}">${u}</a>`).replace(/\n/g, '<br>');

export function createBrevoSender({ apiKey, sender, fetchImpl = fetch }) {
  return async function sendEmail(to, subject, text) {
    let res;
    try {
      res = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ sender: { name: 'ADYA', email: sender }, to: [{ email: to }], subject, textContent: text, htmlContent: toHtml(text) }),
        signal: AbortSignal.timeout(15000),
      });
    } catch (err) {
      throw new Error(`Brevo request failed: ${err?.name ?? 'error'}`, { cause: err }); // never echo err.message, may contain the address
    }
    if (!res.ok) throw new Error(`Brevo responded ${res.status}`);
  };
}

export function emailSenderFromEnv(env) {
  return env.BREVO_API_KEY && env.BREVO_SENDER ? createBrevoSender({ apiKey: env.BREVO_API_KEY, sender: env.BREVO_SENDER }) : null;
}
