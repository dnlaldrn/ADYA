const buttonClass =
  "cursor-pointer rounded-full bg-[#004671] px-5 py-2.5 text-[#EAFFFF] hover:bg-[#365C73]";

export default function ChatPanel({ aiName, onBack }) {
  const handleSubmit = (event) => {
    event.preventDefault();
  };

  return (
    <section
      aria-label={`Chat with ${aiName}`}
      className="flex flex-col gap-3 rounded-lg border border-[#7298AF] bg-white p-4"
    >
      <h2 className="text-2xl font-bold">Welcome to {aiName}</h2>
      <div role="log" className="min-h-[240px] flex-1">
        Generated information appears here
      </div>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          placeholder="Type your message..."
          aria-label="Message"
          className="flex-1 rounded-full border border-[#7298AF] px-4 py-2.5"
        />
        <button type="submit" aria-label="Send" className={buttonClass}>➤</button>
      </form>
      <button type="button" onClick={onBack} className={`${buttonClass} self-start`}>
        ← Back
      </button>
    </section>
  );
}