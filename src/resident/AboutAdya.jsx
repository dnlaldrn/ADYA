const about = {
  en: {
    description: [
      "ADYA helps residents in the Philippines understand the hazards around a place they choose. It brings together official PAGASA warnings, current weather and a 14-day forecast, satellite cloud and rainfall images, mapped flood, landslide and storm-surge susceptibility, nearby critical facilities and emergency hotlines, in English and Filipino. Hazard maps currently cover the Batangas pilot.",
      "Scout, ADYA's assistant, explains the assessment in plain language. Answers about warnings and hotlines come straight from the data, not from the language model. The selected area is saved on your device so it can still be viewed offline.",
      "ADYA is not an official warning service, and missing data does not mean an area is safe. Always follow PAGASA and your LGU, barangay or MDRRMO.",
    ],
    references: "References",
  },
  fil: {
    description: [
      "Tinutulungan ng ADYA ang mga residente sa Pilipinas na maunawaan ang mga panganib sa lugar na kanilang pipiliin. Pinagsasama nito ang mga opisyal na babala ng PAGASA, kasalukuyang panahon at 14 na araw na forecast, mga larawan ng ulap at ulan mula sa satellite, mga mapa ng susceptibility sa baha, pagguho ng lupa at daluyong, mga kalapit na kritikal na pasilidad at mga emergency hotline, sa English at Filipino. Sa ngayon, ang pilot sa Batangas ang sakop ng mga hazard map.",
      "Ipinapaliwanag ni Scout, ang katuwang ng ADYA, ang assessment sa simpleng salita. Ang mga sagot tungkol sa babala at hotline ay direktang mula sa datos, hindi sa language model. Naka-save sa inyong device ang napiling lugar kaya makikita pa rin ito kahit offline.",
      "Hindi opisyal na serbisyo ng babala ang ADYA, at ang kulang na datos ay hindi nangangahulugang ligtas ang lugar. Laging sundin ang PAGASA at ang inyong LGU, barangay o MDRRMO.",
    ],
    references: "Mga sanggunian",
  },
};

// [source, what ADYA uses it for (en, fil), link]
const references = [
  ["UP NOAH", "Flood, landslide and storm-surge hazard maps", "Mga hazard map ng baha, pagguho ng lupa at daluyong", "https://noah.up.edu.ph/"],
  ["PAGASA-DOST", "Official public alerts (CAP feed)", "Mga opisyal na babala (CAP feed)", "https://publicalert.pagasa.dost.gov.ph/"],
  ["Open-Meteo", "14-day weather forecast", "14 na araw na forecast", "https://open-meteo.com/"],
  ["NASA GIBS", "Himawari satellite cloud images", "Mga larawan ng ulap mula sa Himawari satellite", "https://nasa-gibs.github.io/gibs-api-docs/"],
  ["NASA GPM IMERG", "Satellite-estimated rainfall", "Tantiya ng ulan mula sa satellite", "https://gpm.nasa.gov/data/imerg"],
  ["OpenStreetMap contributors", "Critical facilities and map data", "Mga kritikal na pasilidad at datos ng mapa", "https://www.openstreetmap.org/copyright"],
  ["OpenFreeMap", "Street map tiles", "Mga tile ng mapa", "https://openfreemap.org/"],
  ["EOX Sentinel-2 cloudless", "Satellite base map", "Satellite na base map", "https://s2maps.eu"],
  ["Photon", "Location suggestions", "Mungkahing lokasyon", "https://photon.komoot.io/"],
  ["Nominatim", "Location search", "Paghahanap ng lokasyon", "https://nominatim.org/"],
  ["eGovPH emergency directory", "National hotlines; local numbers come from LGU and agency pages", "Pambansang hotline; ang lokal na numero ay mula sa pahina ng LGU at ahensya", "https://ehotlines.e.gov.ph/"],
  ["Ollama (Qwen2.5)", "Scout's language model", "Language model ni Scout", "https://ollama.com/"],
  ["three.js", "Globe textures", "Mga texture ng globo", "https://threejs.org/"],
];

export default function AboutAdya({ language }) {
  const fil = language === "fil";
  const text = fil ? about.fil : about.en;
  return (
    <div className="about-adya">
      {text.description.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      <h3>{text.references}</h3>
      <ul>
        {references.map(([source, en, tl, href]) => (
          <li key={href}>
            <a href={href} target="_blank" rel="noopener noreferrer">
              {source}
            </a>
            <span>{fil ? tl : en}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
