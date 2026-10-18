import { useState, useRef, useEffect } from "react";

const buttonClass =
  "cursor-pointer rounded-full bg-[#004671] px-5 py-2.5 text-[#EAFFFF] hover:bg-[#365C73]";

export default function ChatPanel({ aiName = "Scout", onBack }) {
  const [messages, setMessages] = useState([]); // each message: { role: 'user'|'assistant', content: string }
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const bubbleStyle = {
    padding: '15px',
    backgroundColor: '#eff4f8',
    borderRadius: '8px',
    fontSize: '14px',
    lineHeight: '1.65',
    color: '#263f5e'
  };

  const userBubbleStyle = {
    ...bubbleStyle,
    backgroundColor: '#073a57',
    color: 'white',
    marginLeft: '28px'
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput("");
    setLoading(true);

    // Add user message to chat
    setMessages((prev) => [
      ...prev,
      { role: "user", content: userMessage }
    ]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: userMessage,
          // Optionally, we could send latitude/longitude if we have them from context.
          // For now, we leave them out; the user can include location in their message.
        })
      });

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      const data = await response.json();
      const aiMessage = data.response || "Sorry, I couldn't generate a response.";

      // Add AI response
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: aiMessage }
      ]);
    } catch (error) {
      console.error("Chat error:", error);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Error: Unable to reach the AI service. Please try again later." }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-label={`Chat with ${aiName}`}
      className="flex flex-col gap-3 rounded-lg border border-[#7298AF] bg-white p-4"
    >
      {/* Header with AI name and avatar */}
      <div className="flex items-center gap-3">
        {/* Scout duck character avatar - we can reuse the DuckCharacter component */}
        <div className="flex-shrink-0">
          {/* Import DuckCharacter if available, or use a simple SVG/emoji for now */}
          {/* Since DuckCharacter is a Three.js canvas, we might want to use a simpler representation here.
              For simplicity, we'll use an emoji or a small image. */}
          <div className="text-4xl">🦆</div>
          {/* Alternatively, if you want to use the actual DuckCharacter, you need to import it:
          import DuckCharacter from '../components/Duck/Duckcharacter';
          Then: <DuckCharacter size={36} /> */}
        </div>
        <div>
          <h2 className="text-2xl font-bold">Welcome to {aiName}</h2>
          <p className="text-sm text-muted-foreground">
            Your friendly duck assistant for weather and hazard info
          </p>
        </div>
      </div>

      {/* Chat log */}
      <div role="log" className="min-h-[240px] flex-1 overflow-y-auto pb-2" ref={messagesEndRef}
           style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {messages.map((msg, idx) => {
          if (msg.role === "user") {
            return (
              <div key={idx} style={{ maxWidth: '80%', ...userBubbleStyle }}>
                {msg.content}
              </div>
            );
          } else {
            return (
              <div key={idx} style={{ position: 'relative', display: 'inline-block', maxWidth: '80%' }}>
                <div style={bubbleStyle}>{msg.content}</div>
                <div style={{
                  position: 'absolute',
                  left: '-8px',
                  top: '16px',
                  borderWidth: '8px',
                  borderStyle: 'solid',
                  borderColor: 'transparent #eff4f8 transparent transparent'
                }}></div>
              </div>
            );
          }
        })}
        {loading && (
          <div style={{ maxWidth: '80%' }}>
            <div style={{
              ...bubbleStyle,
              backgroundColor: '#eff4f8',
              color: '#1a1a1a'
            }}>
              Scout is thinking...
            </div>
          </div>
        )}
      </div>

      {/* Input form */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          placeholder="Ask Scout about weather, hazards, or anything..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          aria-label="Message"
          disabled={loading}
          className="flex-1 rounded-full border border-[#7298AF] px-4 py-2"
        />
        <button type="submit" disabled={loading} aria-label="Send" className={buttonClass}>
          ➤
        </button>
      </form>

      {/* Back button */}
      <button type="button" onClick={onBack} className={`${buttonClass} self-start`}>
        ← Back
      </button>
    </section>
  );
}