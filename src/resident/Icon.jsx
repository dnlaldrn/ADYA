const paths = {
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 5 5" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  phone: (
    <path d="m7 3 3 5-3 3a16 16 0 0 0 6 6l3-3 5 3v4c-10 2-20-8-18-18h4Z" />
  ),
  hospital: (
    <>
      <path d="M4 23V5h16v18M9 23v-5h6v5M2 23h20M12 8v6m-3-3h6" />
    </>
  ),
  building: (
    <>
      <path d="M4 23V4h16v19M9 23v-5h6v5M2 23h20M8 8h1m6 0h1M8 12h1m6 0h1" />
    </>
  ),
  arrow: (
    <>
      <path d="M4 12h15m-6-6 6 6-6 6" />
    </>
  ),
  back: (
    <>
      <path d="M20 12H5m6-6-6 6 6 6" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  layers: (
    <>
      <path d="m12 3 10 6-10 6L2 9l10-6Zm-10 11 10 6 10-6M2 19l10 6 10-6" />
    </>
  ),
  map: (
    <>
      <path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 1v4m0 14v4M1 12h4m14 0h4" />
    </>
  ),
  warning: (
    <>
      <path
        d="m10.2 3.5-9 15.7A1.8 1.8 0 0 0 2.8 22h18.4a1.8 1.8 0 0 0 1.6-2.8l-9-15.7a2.1 2.1 0 0 0-3.6 0Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M12 8v6m0 3v.5" stroke="white" strokeWidth="2.5" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="10" fill="currentColor" stroke="none" />
      <path d="M12 10v7m0-11v.5" stroke="white" strokeWidth="2.5" />
    </>
  ),
  rain: (
    <>
      <path
        d="M5 16a5 5 0 0 1-1-9 6 6 0 0 1 11-2 5.5 5.5 0 0 1 4 11Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="m6 19-1 2m7-2-1 3m7-3-1 2" strokeWidth="2.5" />
    </>
  ),
  chart: (
    <>
      <path
        d="M3 15h4v7H3Zm7-6h4v13h-4Zm7-7h4v20h-4Z"
        fill="currentColor"
        stroke="none"
      />
    </>
  ),
  satellite: (
    <>
      <path
        d="m10 6 8 8-4 4-8-8Zm4-4 8 8-4 4-8-8ZM2 14l8 8 4-4-8-8Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M3 7a4 4 0 0 1 4-4m10 18a4 4 0 0 0 4-4M4 4l3 3m10 10 3 3" />
    </>
  ),
  flood: (
    <>
      <path
        d="M2 5q3 4 6 0 3 4 6 0 3 4 8 0M2 12q3 4 6 0 3 4 6 0 3 4 8 0M2 19q3 4 6 0 3 4 6 0 3 4 8 0"
        strokeWidth="2.7"
      />
    </>
  ),
  mountain: (
    <>
      <path
        d="m2 22 8-19 7 19Zm11 0 6-12 4 12Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="m16 6 2 3-2 3m4 3 2 3" />
    </>
  ),
  wave: (
    <>
      <path
        d="M2 18c3-1 3-7 7-12 4-5 10-2 10 1-7-3-9 7-3 9 2 1 4 0 6-1-1 5-5 6-10 3-4 3-7 3-10 0Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M2 22q4 2 8 0 4 2 8 0 2 1 4 0" />
    </>
  ),
  clipboard: (
    <>
      <path d="M8 4H4v18h16V4h-4M9 2h6v5H9V2Zm-2 9 2 2 3-3m-5 7 2 2 3-3m2-4h3m-3 6h3" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  tilt: (
    <>
      <path d="m3 16 9-12 9 12-9 5-9-5Zm0 0h18" />
    </>
  ),
  close: <path d="m6 6 12 12M6 18 18 6" />,
  send: (
    <>
      <path d="m3 3 19 9-19 9 4-9-4-9Zm4 9h15" />
    </>
  ),
};

export default function Icon({ name, size = 24, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 26"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {paths[name] || paths.info}
    </svg>
  );
}
