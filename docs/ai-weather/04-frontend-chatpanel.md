# Phase 4: Enhancing the Frontend ChatPanel

## Overview
This phase updates the existing `ChatPanel` component to actually send messages to the backend `/api/chat` endpoint, display responses, and optionally integrate weather data. We'll also adjust the UI to show the Scout duck character as the AI avatar.

## About the Existing ChatPanel
The current `ChatPanel` (src/components/ChatPanel/ChatPanel.jsx) is a stub with a form that does nothing. We'll replace its logic with real API calls and state management.

## Steps

### 1. Install Any Required Frontend Dependencies
We'll use `fetch` API which is available in modern browsers. No extra dependencies needed.
If you prefer to use axios, you can install it, but we'll stick with fetch.

### 2. Update ChatPanel.jsx
Replace the content of `src/components/ChatPanel/ChatPanel.jsx` with the following:

```jsx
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

  // Optional: handle Enter key in textarea (already handled by form onSubmit)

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
      <div role="log" className="min-h-[240px] flex-1 overflow-y-auto pb-2" ref={messagesEndRef}>
        {messages.map((msg, idx) => {
          const isUser = msg.role === "user";
          return (
            <div key={idx} className={`flex ${isUser ? "justify-end" : "justify-start"} mb-2`}>
              <div
                className={`rounded-lg px-4 py-2 max-w-[80%] ${
                  isUser
                    ? "bg-[#004671] text-[#EAFFFF]"
                    : "bg-[#F0F0F0] text-[#1A1A1A]"
                }`}
              >
                {msg.content}
              </div>
            </div>
          );
        })}
        {loading && (
          <div className="flex justify-start mb-2">
            <div className="rounded-lg px-4 py-2 max-w-[80%] bg-[#F0F0F0] text-[#1A1A1A] animate-pulse">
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
```

### 3. Import DuckCharacter (Optional)
If you want to use the actual Three.js duck character in the chat header, you need to import `DuckCharacter` from `../components/Duck/Duckcharacter`. However, note that the DuckCharacter component uses a canvas and may be heavy if multiple instances are used. For the chat header, a small static version or emoji is sufficient.

If you decide to use it, add at the top:
```jsx
import DuckCharacter from '../components/Duck/Duckcharacter';
```
and replace the emoji div with:
```jsx
<DuckCharacter size={36} />
```
Be mindful of performance.

### 4. Styling Adjustments
We used Tailwind-like classes (the project seems to use Tailwind CSS based on class names). Adjust if needed.
If your project doesn't use Tailwind, you may need to convert to regular CSS or use the existing styling conventions.
Check other components (e.g., Header.jsx) to see the styling pattern.

### 5. Test the ChatPanel
Start the development server (if not already):
```bash
npm run dev
```
Navigate to a page that includes the ChatPanel (you may need to create a route or use an existing one).
Send a message and verify that:
- The message appears in the chat.
- A loading indicator shows while waiting.
- The AI response appears after a few seconds.
- Errors are handled gracefully.

### 6. Integrate Weather Data (Optional Enhancement)
To make the chat more context-aware, you could:
- Use the browser's Geolocation API to get the user's latitude/longitude and send it with each message.
- Or, add a separate button that fetches weather for a location and inserts it into the chat.

Example: Add a "Get Weather" button that calls `/api/weather` with current location and inserts the forecast into the input field.

### 7. Accessibility
Ensure that:
- The chat log has an appropriate `aria-label`.
- Messages are marked up with appropriate roles (we used `role="log"`).
- Inputs have labels (we used `aria-label`).
- Colors meet contrast ratios.

## Next Steps
Proceed to Phase 5: Testing, validation, and final documentation.
