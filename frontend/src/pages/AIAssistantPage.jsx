import React, { useState } from "react";
import { Bot, Send, Sparkles } from "lucide-react";
import { api } from "../api/client";

const SAMPLE_QUESTIONS = [
  "Analyse Reliance Industries.",
  "Compare TCS and Infosys.",
  "What does a high P/E ratio mean?",
  "Explain the risks of investing in small-cap stocks.",
  "Is my portfolio diversified?",
  "Explain the difference between NSE and BSE.",
  "Summarise available market news.",
];

export default function AIAssistantPage() {
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Namaste! I am **StockWise AI**, your educational Indian stock market research assistant. Ask me to analyse any NSE/BSE company, compare peers, explain financial ratios, check your portfolio diversification, or summarise market news.",
      mode: "ready",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const sendMessage = async (textToSend) => {
    const q = (textToSend ?? input).trim();
    if (!q || busy) return;
    if (!textToSend) setInput("");

    const nextHistory = [...messages, { role: "user", content: q }];
    setMessages(nextHistory);
    setBusy(true);

    try {
      const res = await api.post("/ai/chat", {
        message: q,
        history: nextHistory.slice(-6).map((m) => ({ role: m.role, content: m.content })),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.answer,
          mode: res.mode,
          fallback_note: res.fallback_note,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `Error: ${err.message || "Unable to reach AI service."}` },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Bot className="h-6 w-6 text-emerald-500" />
            StockWise AI Assistant
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Educational stock research grounded in available company data. Uses configurable LLM API or built-in rule-based engine.
          </p>
        </div>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {SAMPLE_QUESTIONS.map((q) => (
          <button
            key={q}
            onClick={() => sendMessage(q)}
            className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-white dark:bg-navy-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 transition"
          >
            <Sparkles className="h-3 w-3 text-emerald-500" />
            {q}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="card-surface flex flex-col h-[540px]">
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-sm whitespace-pre-wrap leading-relaxed ${
                  m.role === "user"
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 dark:bg-navy-850 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
                }`}
              >
                {m.content}
                {m.mode && m.role === "assistant" && m.mode !== "ready" && (
                  <div className="mt-2 pt-1.5 border-t border-slate-200 dark:border-slate-700 text-[10px] text-slate-400">
                    Engine: {m.mode} {m.fallback_note ? `• ${m.fallback_note}` : ""}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && <div className="text-xs text-slate-400 animate-pulse">Analysing available NSE/BSE data...</div>}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about Indian stocks, ratios, portfolio diversification, or market news..."
            className="input-field"
          />
          <button type="submit" disabled={busy || !input.trim()} className="btn-primary shrink-0">
            <Send className="h-4 w-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
