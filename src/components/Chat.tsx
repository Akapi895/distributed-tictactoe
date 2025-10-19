import React, { useState, useRef, useEffect } from 'react';
import type { PlayerRole } from '../types/websocket';

interface ChatProps {
  messages: Array<{
    from: PlayerRole;
    message: string;
    timestamp: number;
  }>;
  onSend: (message: string) => void;
  playerRole: PlayerRole;
}

const Chat: React.FC<ChatProps> = ({ messages, onSend, playerRole }) => {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    if (input.trim()) {
      onSend(input);
      setInput('');
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  const getMessageColor = (from: PlayerRole) => {
    if (from === 'ODD') return 'text-sky-400';
    if (from === 'EVEN') return 'text-[#1E90FF]';
    return 'text-purple-400'; // Spectator
  };

  const getSenderLabel = (from: PlayerRole) => {
    if (from === null) return 'Spectator';
    if (from === playerRole) return `${from} (You)`;
    return from;
  };

  return (
    <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-2xl shadow-2xl flex flex-col h-full max-h-[700px]">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#1E90FF] to-[#0066CC] px-6 py-4 rounded-t-2xl">
        <h3 className="font-bold text-lg flex items-center gap-2 text-white">
          <span className="text-xl">💬</span>
          <span>Chat</span>
        </h3>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-5 space-y-3 min-h-0 bg-slate-800/30">
        {messages.length === 0 ? (
          <div className="text-center text-slate-500 py-12">
            <p className="text-4xl mb-2">💭</p>
            <p className="font-semibold">No messages yet</p>
            <p className="text-sm mt-1">Start chatting! 👋</p>
          </div>
        ) : (
          <>
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`
                  p-3 rounded-xl transition-all duration-200 backdrop-blur-sm
                  ${msg.from === playerRole
                    ? 'bg-[#1E90FF]/20 border-l-4 border-[#1E90FF] ml-6'
                    : 'bg-slate-700/50 border-l-4 border-slate-500 mr-6'
                  }
                `}
              >
                <div className="flex items-baseline justify-between mb-1">
                  <span className={`font-bold text-sm ${getMessageColor(msg.from)}`}>
                    {getSenderLabel(msg.from)}
                  </span>
                  <span className="text-xs text-slate-500">
                    {formatTime(msg.timestamp)}
                  </span>
                </div>
                <p className="text-white text-sm break-words">
                  {msg.message}
                </p>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input */}
      <div className="p-5 border-t border-slate-700 bg-slate-800/50 rounded-b-2xl">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type message..."
            maxLength={200}
            className="
              flex-1 px-4 py-3 border-2 border-slate-600 rounded-xl bg-slate-700/50 text-white placeholder-slate-400
              focus:outline-none focus:ring-2 focus:ring-[#1E90FF] focus:border-transparent
              text-sm transition-all
            "
          />
          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="
              px-5 py-3 bg-gradient-to-r from-[#1E90FF] to-[#0066CC]
              text-white rounded-xl font-bold text-sm
              hover:from-[#0080FF] hover:to-[#0055BB]
              disabled:opacity-40 disabled:cursor-not-allowed
              transition-all duration-200 shadow-lg hover:shadow-xl
              transform hover:-translate-y-0.5 active:translate-y-0
            "
          >
            Send
          </button>
        </div>
        <p className="text-xs text-slate-500 mt-2">
          Press Enter • Max 200 chars
        </p>
      </div>
    </div>
  );
};

export default Chat;
