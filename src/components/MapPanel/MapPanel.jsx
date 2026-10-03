export default function MapPanel({ compact = false }) {
  return (
    <section
      aria-label="Map"
      className="flex flex-col gap-2 rounded-lg border border-[#7298AF] bg-white p-3"
    >
      {!compact && (
        <fieldset>
          <legend className="font-bold">Legend</legend>
          <label className="block"><input type="checkbox" /> Legend 1</label>
          <label className="block"><input type="checkbox" /> Legend 2</label>
        </fieldset>
      )}
      <div className="grid min-h-[300px] flex-1 place-items-center rounded-lg bg-[#C2E8FF] text-2xl font-bold text-[#365C73]">
        MAP
      </div>
    </section>
  );
}