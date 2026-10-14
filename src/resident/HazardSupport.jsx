import Icon from './Icon';
import ScoutCharacter from './ScoutCharacter';

export default function HazardSupport({ title, location, language, headingRef, onScout }) {
  const fil = language === 'fil';
  const hotlines = fil ? ['Lokal na disaster office', 'Bumbero at rescue', 'Serbisyong medikal'] : ['Local disaster office', 'Fire & rescue', 'Emergency medical services'];
  const facilities = fil ? ['Mga ospital at klinika', 'Mga evacuation shelter at assembly point', 'Mga fire station', 'Mga police station', 'Mga paaralan'] : ['Hospitals & clinics', 'Evacuation shelters & assembly points', 'Fire stations', 'Police stations', 'Schools'];
  return <div className="detail-view hazard-support">
    <h2 ref={headingRef} tabIndex={-1}>{title}</h2>
    <p className="view-location"><Icon name="pin" size={17}/>{location.label}</p>
    <p className="support-preview">{fil ? 'Hindi pa konektado ang mga numero ng hotline. Makikita ang mga pasilidad mula sa OpenStreetMap sa local view ng mapa.' : 'Hotline numbers are not connected yet. OpenStreetMap facilities appear in local map view.'}</p>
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
        <Icon name={['hospital', 'pin', 'building', 'building', 'building'][index]} size={22}/>
        <div><strong>{name}</strong><span>{fil ? 'Tingnan ang mga marker sa local view. Maaaring may kulang na datos.' : 'See markers in local view. Coverage may be incomplete.'}</span></div>
      </li>)}</ul>
    </section>
    <button className="hazard-support-scout" onClick={onScout}>
      <ScoutCharacter size={42}/><span><strong>{fil ? 'Magtanong kay Scout' : 'Ask Scout'}</strong><small>{fil ? 'Pag-usapan ang hazard na ito.' : 'Talk through this hazard.'}</small></span><Icon name="arrow" size={21}/>
    </button>
  </div>;
}
