import DuckCharacter from "../Duck/Duckcharacter";

const buttonClass =
  "cursor-pointer rounded-full bg-[#004671] px-5 py-2.5 text-[#EAFFFF] hover:bg-[#365C73]";

export default function InfoPanel({ location, aiName, onChatOpen }) {
  return (
    <section aria-label="Location information" className="flex flex-col gap-4">
      <p className="rounded-full border border-[#7298AF] bg-white px-4 py-2.5">
        📍 {location?.label}
      </p>
      <section className="min-h-[160px] flex-1 rounded-lg border border-[#7298AF] bg-white p-3">
        <h2 className="text-base font-bold">Information / Forecast</h2>
      </section>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <DuckCharacter size={64} />
          <button type="button" onClick={onChatOpen} className={buttonClass}>
            Chat with {aiName}
          </button>
        </div>
        <button type="button" className={buttonClass}>Get SMS</button>
      </div>
    </section>
  );
}