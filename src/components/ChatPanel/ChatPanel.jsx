import ScoutCharacter from "./ScoutCharacter";
import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import ScoutCharacter from "./ScoutCharacter";
import HazardSupport from "./HazardSupport";
import { copy } from "./assessment";
import {
  disconnectedConditions,
  icons,
  presentHazard,
  titles,
} from "./presentation";
import { getScoutReply } from "./scout";
import { palettes } from "./mapProducts";

export function ScoutConversation({ session, language, hidden }) {
  const [messages, setMessages] = useState([]),
    [question, setQuestion] = useState(""),
    [sending, setSending] = useState(false);
  const timer = useRef(null);
  const bubbles = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    bubbles.current?.scrollTo({
      top: bubbles.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, sending]);
  function send(input) {
    const message = input.trim();
    if (!message || sending) return;
    setQuestion("");
    setSending(true);
    setMessages((items) => [...items, { role: "user", text: message }]);
    const reply = getScoutReply(message, { session, language });
    timer.current = setTimeout(() => {
      setMessages((items) => [...items, { role: "scout", ...reply }]);
      setSending(false);
    }, 350);
  }
  return (
    <div
      className={`scout-conversation min-h-0 flex-1 flex-col ${hidden ? "hidden" : "flex"}`}
    >
      {/* Stage: bubbles at the top-right, duck at the bottom-left */}
      <div className="flex min-h-0 flex-1 flex-col justify-end py-3">
        <div className="pointer-events-none self-start">
          <ScoutCharacter size={220} />
        </div>
      </div>

      <form
        className="scout-input flex items-center gap-2 pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          send(question);
        }}
      >
        <label className="sr-only" htmlFor="scout-question">
          Ask Scout a question
        </label>
        <input
          id="scout-question"
          className="min-w-0 flex-1 rounded-full border border-slate-300 bg-white px-4 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask Scout"
          maxLength={1000}
        />
        <button
          type="submit"
          aria-label="Send question"
          disabled={sending || !question.trim()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/50 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          <Icon name="send" size={22} />
        </button>
      </form>
    </div>
  );
}