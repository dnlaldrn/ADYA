import Icon from './Icon';
import ScoutCharacter from './ScoutCharacter';

export default function HazardSupport({ title, location, language, headingRef, onScout }) {
  const fil = language === 'fil';
  const hotlines = fil ? ['Lokal na disaster office', 'Bumbero at rescue', 'Serbisyong medikal'] : ['Local disaster office', 'Fire & rescue', 'Emergency medical services'];
  const facilities = fil ? ['Mga ospital at klinika', 'Mga evacuation center', 'Mga fire station'] : ['Hospitals & clinics', 'Evacuation centers', 'Fire stations'];
  return <div className="detail-view hazard-support">
    <h2 ref={headingRef} tabIndex={-1}>{title}</h2>
    <p className="view-location"><Icon name="pin" size={17}/>{location.label}</p>
    <p className="support-preview">{fil ? 'UI preview lamang. Hindi pa konektado ang mga numero ng hotline at lokasyon ng pasilidad.' : 'UI preview only. Hotline numbers and facility locations are not connected yet.'}</p>
    <section className="support-directory" aria-labelledby="support-hotlines-title">
      <h3 id="support-hotlines-title">{fil ? 'Mga hotline' : 'Hotlines'}</h3>
      <ul>{hotlines.map(name => <li key={name}>
        <Icon name="phone" size={21}/>
        <div><strong>{name}</strong><span>{fil ? 'Wala pang numero' : 'Number pending'}</span></div>
        <button disabled aria-label={`${fil ? 'Tawagan' : 'Call'} ${name}`}>{fil ? 'Tumawag' : 'Call'}</button>
      </li>)}</ul>
    </section>
    <section className="support-directory" aria-labelledby="support-facilities-title">
      <h3 id="support-facilities-title">{fil ? 'Mga kritikal na pasilidad' : 'Critical facilities'}</h3>
      <ul>{facilities.map((name, index) => <li key={name}>
        <Icon name={['hospital', 'pin', 'building'][index]} size={22}/>
        <div><strong>{name}</strong><span>{fil ? 'Wala pang lokasyon at detalye' : 'Locations and details pending'}</span></div>
      </li>)}</ul>
    </section>
    <button className="hazard-support-scout" onClick={onScout}>
      <ScoutCharacter size={42}/><span><strong>{fil ? 'Magtanong kay Scout' : 'Ask Scout'}</strong><small>{fil ? 'Pag-usapan ang hazard na ito.' : 'Talk through this hazard.'}</small></span><Icon name="arrow" size={21}/>
    </button>
  </div>;
}
