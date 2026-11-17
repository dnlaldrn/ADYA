import { useEffect, useRef, useState } from "react";

const copy = {
  en: {
    consent: "We'll email you only when PAGASA reports a new Low Pressure Area inside PAR. You can stop anytime.",
    email: "Email address",
    emails: "Language of the emails",
    send: "Send code",
    sent: "We sent a 6-digit code to your email. Check spam if you don't see it.",
    code: "6-digit code",
    confirm: "Confirm",
    change: "Change email",
    done: "You're subscribed.",
    invalid_params: "Enter an email address like juan@gmail.com.",
    rate_limited: "Too many codes requested. Try again later.",
    invalid_code: "That code didn't match.",
    alerts_full: "Email alerts are full for now. Follow PAGASA for LPA updates.",
    unavailable: "Email alerts aren't available right now. Try again later.",
  },
  fil: {
    consent: "Mag-e-email lang kami kapag may bagong Low Pressure Area sa loob ng PAR ayon sa PAGASA. Puwede kang huminto anumang oras.",
    email: "Email address",
    emails: "Wika ng mga email",
    send: "Ipadala ang code",
    sent: "Nagpadala kami ng 6-digit na code sa iyong email. Tingnan ang spam kung wala ito.",
    code: "6-digit na code",
    confirm: "Kumpirmahin",
    change: "Palitan ang email",
    done: "Naka-subscribe ka na.",
    invalid_params: "Maglagay ng email address tulad ng juan@gmail.com.",
    rate_limited: "Masyadong maraming code ang hiniling. Subukan ulit mamaya.",
    invalid_code: "Hindi tugma ang code.",
    alerts_full: "Puno na ang email alerts sa ngayon. Sundan ang PAGASA para sa LPA updates.",
    unavailable: "Hindi available ang email alerts ngayon. Subukan ulit mamaya.",
  },
};

async function post(path, body) {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) return null;
    const json = await response.json().catch(() => null);
    return json?.error?.code ?? "unavailable";
  } catch {
    return "unavailable";
  }
}

export default function EmailAlerts({ language }) {
  const t = copy[language === "fil" ? "fil" : "en"];
  const [email, setEmail] = useState("");
  const [emailLanguage, setEmailLanguage] = useState(language === "fil" ? "fil" : "en");
  const [code, setCode] = useState("");
  const [step, setStep] = useState("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sentEmail, setSentEmail] = useState("");
  const codeInput = useRef(null);
  const emailInput = useRef(null);
  useEffect(() => {
    if (step === "code") codeInput.current?.focus();
  }, [step]);

  async function submit(event, path, body, next) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const failure = await post(path, body);
    setBusy(false);
    if (failure) setError(failure in t ? failure : "unavailable");
    else {
      if (next === "code") setSentEmail(email);
      setStep(next);
    }
  }

  return (
    <div className="email-alerts">
      <p>{t.consent}</p>
      <form
        onSubmit={(e) => {
          if (step !== "email") return e.preventDefault(); // implicit Enter submit must not resend
          submit(e, "/api/alerts/subscribe", { email, language: emailLanguage }, "code");
        }}
      >
        <label>
          {t.email}
          <input
            ref={emailInput}
            type="email"
            autoComplete="email"
            required
            readOnly={step !== "email"}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <fieldset>
          <legend>{t.emails}</legend>
          {[["en", "English"], ["fil", "Filipino"]].map(([value, label]) => (
            <label key={value}>
              <input
                type="radio"
                name="alert-language"
                value={value}
                checked={emailLanguage === value}
                onChange={() => setEmailLanguage(value)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        {step === "email" ? (
          <button key="send" type="submit" disabled={busy}>{t.send}</button>
        ) : (
          <button
            key="change"
            type="button"
            onClick={() => { setStep("email"); setCode(""); setError(null); emailInput.current?.focus(); }}
          >
            {t.change}
          </button>
        )}
      </form>
      {step === "code" && (
        <form onSubmit={(e) => submit(e, "/api/alerts/verify", { email: sentEmail, code }, "done")}>
          <label>
            {t.code}
            <input
              ref={codeInput}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button type="submit" disabled={busy}>{t.confirm}</button>
        </form>
      )}
      <p className={error ? "email-alerts-status is-error" : "email-alerts-status"} role="status" aria-live="polite">
        {error ? t[error] : step === "code" ? t.sent : step === "done" ? t.done : ""}
      </p>
    </div>
  );
}
