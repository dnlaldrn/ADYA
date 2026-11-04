import { useEffect, useId, useState } from "react";
import directory from "../../data/hotlines/batangas.json";
import Icon from "./Icon";
import { reverseArea, selectHotlines } from "./hotlines";

const areaCache = new Map();
const nationalOnly = {
  philippines: true,
  batangas: false,
  municipalityId: null,
};
const contactLabels = {
  "emergency-hotline": ["Emergency hotline", "Emergency hotline"],
  "coordination-office": ["Coordination office", "Tanggapan ng koordinasyon"],
  "text-hotline": ["Text hotline", "Hotline para sa text"],
  "fire-station": ["Fire station", "Istasyon ng bumbero"],
  "health-office": ["Health office", "Tanggapan ng kalusugan"],
  "response-office": [
    "Disaster response office",
    "Tanggapan sa pagtugon sa sakuna",
  ],
  "hospital-contact": ["Hospital contact", "Kontak ng ospital"],
  "response-unit": ["Response unit", "Response unit"],
  "police-station": ["Police station", "Istasyon ng pulis"],
  "ambulance-contact": ["Ambulance contact", "Kontak ng ambulansya"],
  "shared-routing": ["Shared routing number", "Pinagsasaluhang numero"],
};

export default function HotlineDirectory({ location, language }) {
  const fil = language === "fil";
  const id = useId();
  const [lookup, setLookup] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [municipalityId, setMunicipalityId] = useState("");
  const { lat, lon } = location ?? {};
  const key = location ? `${lat}:${lon}` : null;
  const current = lookup?.key === key ? lookup : null;
  const area = municipalityId
    ? { philippines: true, batangas: true, municipalityId }
    : current?.area ?? nationalOnly;
  const municipality = directory.municipalities.find(
    (item) => item.id === area.municipalityId,
  );
  const hotlines = selectHotlines(directory, area);

  useEffect(() => {
    if (key === null || municipalityId) return;
    const controller = new AbortController();
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        let result = areaCache.get(key);
        if (!result) {
          result = await reverseArea(
            { lat, lon, signal: controller.signal },
            directory.municipalities,
          );
          if (!active) return;
          if (areaCache.size >= 20)
            areaCache.delete(areaCache.keys().next().value);
          areaCache.set(key, result);
        }
        if (active) setLookup({ key, area: result, status: "ready" });
      } catch {
        if (active) setLookup({ key, area: nationalOnly, status: "error" });
      }
    }, 400);
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, lat, lon, attempt, municipalityId]);

  const status = municipality
    ? `${municipality.name}, Batangas`
    : !location
      ? fil
        ? "Mga pambansang hotline. Pumili ng lungsod o bayan para sa mga lokal na kontak."
        : "National hotlines. Choose a municipality for local contacts."
      : !current
        ? fil
          ? "Hinahanap ang mga lokal na kontak… Mga pambansang hotline muna."
          : "Finding local contacts… National hotlines shown for now."
        : current.status === "error"
          ? fil
            ? "Hindi matukoy ang bayan. Mga pambansang hotline muna."
            : "Could not identify your municipality. National hotlines shown for now."
          : area.batangas
            ? fil
              ? "Batangas · Hindi matukoy ang bayan. Mga panlalawigan at pambansang kontak."
              : "Batangas · Municipality not identified. Provincial and national contacts."
            : area.philippines
              ? fil
                ? "Sa labas ng Batangas · Mga pambansang hotline lamang."
                : "Outside Batangas · National hotlines only."
              : fil
                ? "Walang kontak sa katalogong ito para sa lokasyong ito."
                : "This catalogue has no contacts for this location.";

  function scopeLabel(hotline) {
    if (hotline.scope === "national") return fil ? "Pambansa" : "National";
    if (hotline.scope === "province")
      return fil ? "Lalawigan ng Batangas" : "Batangas province";
    const name = directory.municipalities.find(
      (item) => item.id === hotline.municipalityId,
    )?.name;
    return hotline.municipalityId === area.municipalityId
      ? name
      : `${fil ? "Referral" : "Poster-listed referral"} · ${name}`;
  }

  return (
    <section
      className="support-directory hotline-directory"
      aria-labelledby={`${id}-title`}
    >
      <h3 id={`${id}-title`}>{fil ? "Mga hotline" : "Hotlines"}</h3>
      <label className="hotline-municipality-label" htmlFor={`${id}-municipality`}>
        {fil ? "Lungsod / bayan" : "Municipality"}
      </label>
      <div className="hotline-municipality-control">
        <select
          className="hotline-municipality"
          id={`${id}-municipality`}
          value={municipalityId}
          onChange={(event) => setMunicipalityId(event.target.value)}
        >
          <option value="">
            {location
              ? fil
                ? "Gamitin ang lokasyon sa mapa"
                : "Use map location"
              : fil
                ? "Mga pambansang hotline"
                : "National hotlines"}
          </option>
          {directory.municipalities.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <Icon name="chevron" size={18} />
      </div>
      <p className="hotline-location" role="status">
        {status}
      </p>
      {!municipalityId && current?.status === "error" && (
        <button
          className="hotline-retry"
          onClick={() => {
            setLookup(null);
            setAttempt((value) => value + 1);
          }}
        >
          {fil ? "Subukang muli" : "Retry location lookup"}
        </button>
      )}
      <p className="hotline-context">
        {fil
          ? "Bahagyang katalogo. Kumpirmahin ang serbisyo at oras sa ahensya."
          : "Partial directory. Confirm services and hours with the agency."}{" "}
        {!municipalityId && location && (
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
          >
            {fil
              ? "Lokasyon mula sa OpenStreetMap"
              : "Location matched by OpenStreetMap"}
          </a>
        )}
      </p>
      {directory.categories.map((category) => {
        const contacts = hotlines.filter((hotline) =>
          hotline.categories.includes(category.id),
        );
        return (
          <details className="hotline-category" key={`${key}:${category.id}`}>
            <summary>
              <span>{category.label[fil ? "fil" : "en"]}</span>
              <span className="hotline-count">{contacts.length}</span>
              <Icon name="chevron" size={18} />
            </summary>
            {contacts.length ? (
              <ul>
                {contacts.map((hotline) => (
                  <li className="hotline-contact" key={hotline.id}>
                    <strong>{hotline.name}</strong>
                    <p className="hotline-context">
                      {scopeLabel(hotline)} ·{" "}
                      {contactLabels[hotline.contactType][fil ? 1 : 0]}
                    </p>
                    <div className="hotline-phones">
                      {hotline.phones.map((phone) => (
                        <div key={`${phone.number}:${phone.channel}`}>
                          <a
                            href={`${phone.channel === "sms" ? "sms" : "tel"}:${phone.number}`}
                            aria-label={`${phone.channel === "sms" ? (fil ? "I-text" : "Text") : fil ? "Tawagan" : "Call"} ${hotline.name}: ${phone.sourceNumber}`}
                          >
                            <Icon name="phone" size={16} />
                            {phone.sourceNumber}
                            {phone.channel === "sms" && " (SMS)"}
                          </a>
                          {phone.extensions.length > 0 && (
                            <p className="hotline-context">
                              {fil
                                ? "Hilingin ang extension"
                                : "Request extension"}
                              : {phone.extensions.join(" / ")}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                    <details className="hotline-evidence">
                      <summary>
                        {fil
                          ? "Mga detalye at pinagmulan"
                          : "Contact details & sources"}
                      </summary>
                      <p>{hotline.serviceNotes}</p>
                      <p>
                        {fil ? "Oras" : "Hours"}:{" "}
                        {hotline.hours ??
                          (fil ? "Hindi nakumpirma" : "Not established")}
                      </p>
                      {hotline.phones.map((phone) => (
                        <p key={`${phone.number}:${phone.channel}`}>
                          {phone.sourceNumber} ·{" "}
                          {phone.verificationStatus === "user-supplied"
                            ? fil
                              ? "Ibinigay na kontak"
                              : "Supplied contact"
                            : fil
                              ? "Nakalista sa opisyal na sanggunian"
                              : "Listed by official source"}
                        </p>
                      ))}
                      {hotline.sourceIds.map((id) => {
                        const source = directory.sources[id];
                        return (
                          <p key={id}>
                            {source.url ? (
                              <a
                                href={source.url}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {source.publisher}
                              </a>
                            ) : (
                              source.publisher
                            )}
                            <br />
                            {fil
                              ? "Sinuri o isinalin sa tala"
                              : "Reviewed or transcribed"}
                            : {source.checkedOn}
                            {source.accessMethod === "search-index" &&
                              (fil
                                ? " · Mula sa search index; hindi nakuha ang pahina."
                                : " · Search index; live page not retrieved.")}
                          </p>
                        );
                      })}
                      <p>
                        {fil
                          ? "Hindi nasubukang tawagan ang mga numero. Ang referral ay hindi kumpirmadong saklaw ng serbisyo."
                          : "Numbers have not been call-tested. A referral does not establish service coverage."}
                      </p>
                    </details>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hotline-empty">
                {fil
                  ? "Wala pang nakolektang kontak para sa lokasyong ito."
                  : "No contacts collected for this location yet."}
              </p>
            )}
          </details>
        );
      })}
    </section>
  );
}
