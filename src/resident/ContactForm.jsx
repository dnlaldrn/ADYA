import { useState } from "react";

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
const errors = new Set(["offline", "failed", "empty"]);

// EmailJS IDs are public by design: they ship to the browser.
async function sendInquiry(templateParams) {
  const {
    VITE_EMAILJS_SERVICE_ID: service_id,
    VITE_EMAILJS_TEMPLATE_ID: template_id,
    VITE_EMAILJS_PUBLIC_KEY: user_id,
  } = import.meta.env;
  if (!service_id || !template_id || !user_id) return false;
  try {
    const response = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ service_id, template_id, user_id, template_params: templateParams }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export default function ContactForm({ language }) {
  const t = copy[language === "fil" ? "fil" : "en"];
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!message.trim()) return setStatus("empty");
    if (navigator.onLine === false) return setStatus("offline");
    setStatus("sending");
    setBusy(true);
    const sent = await sendInquiry({
      message: message.trim(),
      reply_to: email.trim(),
      language: language === "fil" ? "fil" : "en",
    });
    if (sent) {
      setEmail("");
      setMessage("");
    }
    setStatus(sent ? "sent" : "failed");
    setBusy(false);
  }

  return (
    <div className="contact-form">
      <p>{t.intro}</p>
      <form onSubmit={submit}>
        <label>
          {t.email}
          <input type="email" autoComplete="email" readOnly={busy} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          {t.message}
          <textarea
            rows={5}
            required
            maxLength={2000}
            readOnly={busy}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>
        <button type="submit" disabled={busy}>{t.send}</button>
      </form>
      <p className={errors.has(status) ? "contact-form-status is-error" : "contact-form-status"} role="status" aria-live="polite">
        {status ? t[status] : ""}
      </p>
    </div>
  );
}
