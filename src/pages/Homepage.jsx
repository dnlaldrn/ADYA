import { useState } from "react";
import Header from "../components/Header/Header";
import HotlineSearch from "../components/HotlineSearch/HotlineSearch";
import MapPanel from "../components/MapPanel/MapPanel";
import InfoPanel from "../components/InfoPanel/InfoPanel";
import ChatPanel from "../components/ChatPanel/ChatPanel";
import Footer from "../components/Footer/Footer";

const AI_NAME = "Scout";

export default function Homepage({ location }) {
  const [chatOpen, setChatOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-[#EAFFFF] text-[#042A41]">
      <Header />
      <HotlineSearch />
      <main
        className={`grid flex-1 gap-4 px-6 pb-4 ${
          chatOpen ? "grid-cols-[1fr_2fr]" : "grid-cols-2"
        }`}
      >
        <MapPanel compact={chatOpen} />
        {chatOpen ? (
          <ChatPanel aiName={AI_NAME} onBack={() => setChatOpen(false)} />
        ) : (
          <InfoPanel
            location={location}
            aiName={AI_NAME}
            onChatOpen={() => setChatOpen(true)}
          />
        )}
      </main>
      <Footer />
    </div>
  );
}