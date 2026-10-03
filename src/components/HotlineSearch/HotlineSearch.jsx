export default function HotlineSearch() {
  return (
    <section
      aria-label="Hotlines"
      className="mx-6 my-3 flex items-center gap-3 rounded-md border border-[#7298AF] bg-white px-4 py-2 focus-within:ring-2 focus-within:ring-[#004671]"
    >
      <label htmlFor="hotline-search" className="font-bold">Hotlines:</label>
      <input
        id="hotline-search"
        type="search"
        placeholder="Search hotlines by city or area..."
        className="flex-1 bg-transparent py-1.5 text-[#042A41] outline-none"
      />
    </section>
  );
}