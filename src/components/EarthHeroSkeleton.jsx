import "./EarthHeroSkeleton.css";

// Eagerly loaded: shown while the EarthHero chunk (three.js) downloads, so it mirrors that layout.
export default function EarthHeroSkeleton() {
  return (
    <section className="earth-skeleton" role="status" aria-label="Loading ADYA">
      <div className="earth-skeleton-globe" />
      <div className="earth-skeleton-title" />
      <div className="earth-skeleton-search" />
    </section>
  );
}
