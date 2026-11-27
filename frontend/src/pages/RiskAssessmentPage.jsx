import React, { useState } from "react";
import { ShieldAlert } from "lucide-react";
import { api } from "../api/client";

const QUESTIONS = [
  {
    key: "duration_score",
    label: "1. What is your primary investment time horizon?",
    options: [
      { score: 1, text: "Short-term (under 2 years)" },
      { score: 2, text: "Medium-term (2–5 years)" },
      { score: 3, text: "Long-term (5+ years)" },
    ],
  },
  {
    key: "goal_score",
    label: "2. What is your main financial goal?",
    options: [
      { score: 1, text: "Capital preservation & regular stability" },
      { score: 2, text: "Balanced growth beating inflation" },
      { score: 3, text: "Aggressive long-term wealth creation" },
    ],
  },
  {
    key: "tolerance_score",
    label: "3. If your equity portfolio drops 20% during a market correction, how would you react?",
    options: [
      { score: 1, text: "Sell to prevent further loss" },
      { score: 2, text: "Hold patiently and monitor fundamentals" },
      { score: 3, text: "Continue SIPs or study quality stocks to add" },
    ],
  },
  {
    key: "experience_score",
    label: "4. How much stock market experience do you have?",
    options: [
      { score: 1, text: "Beginner (just learning)" },
      { score: 2, text: "Intermediate (1–3 years)" },
      { score: 3, text: "Experienced (3+ years across market cycles)" },
    ],
  },
  {
    key: "amount_score",
    label: "5. What share of your investable savings does this represent (after emergency funds)?",
    options: [
      { score: 1, text: "Most of my savings — cannot risk big swings" },
      { score: 2, text: "Moderate portion alongside debt/FDs" },
      { score: 3, text: "Dedicated long-term surplus with separate emergency fund" },
    ],
  },
  {
    key: "liquidity_score",
    label: "6. How soon might you need to withdraw this money?",
    options: [
      { score: 1, text: "Might need it anytime on short notice" },
      { score: 2, text: "Planned milestone in 3–5 years" },
      { score: 3, text: "Do not need it for 5+ years" },
    ],
  },
];

export default function RiskAssessmentPage() {
  const [answers, setAnswers] = useState({
    duration_score: 2,
    goal_score: 2,
    tolerance_score: 2,
    experience_score: 1,
    amount_score: 2,
    liquidity_score: 2,
  });
  const [result, setResult] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    const res = await api.post("/risk-assessment", answers);
    setResult(res);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-emerald-500" />
          Investment Risk Assessment (Educational)
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Understand your educational risk profile and core stock market risk concepts. Not a certified financial suitability assessment.
        </p>
      </div>

      <form onSubmit={submit} className="card-surface p-5 space-y-5">
        {QUESTIONS.map((q) => (
          <div key={q.key} className="space-y-2">
            <div className="text-xs sm:text-sm font-semibold">{q.label}</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {q.options.map((opt) => (
                <button
                  type="button"
                  key={opt.score}
                  onClick={() => setAnswers({ ...answers, [q.key]: opt.score })}
                  className={`p-3 rounded-lg border text-left text-xs transition ${
                    answers[q.key] === opt.score
                      ? "bg-emerald-500/15 border-emerald-500 text-emerald-600 dark:text-emerald-300 font-semibold"
                      : "bg-slate-50 dark:bg-navy-850 border-slate-200 dark:border-slate-800"
                  }`}
                >
                  {opt.text}
                </button>
              ))}
            </div>
          </div>
        ))}
        <button type="submit" className="btn-primary">Calculate Educational Risk Profile</button>
      </form>

      {result && (
        <div className="card-surface p-6 space-y-4 border-emerald-500/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs text-slate-500">Educational Risk Category</div>
              <div className="text-2xl font-bold text-emerald-500">{result.risk_category}</div>
            </div>
            <div className="text-xs font-mono bg-slate-100 dark:bg-navy-850 px-3 py-1.5 rounded-lg">
              Score: {result.total_score} / {result.max_score}
            </div>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">{result.summary}</p>
          <p className="text-xs text-slate-500">{result.allocation_example}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {result.risk_concepts.map((c) => (
              <div key={c.name} className="p-3 rounded-lg bg-slate-50 dark:bg-navy-850 border border-slate-200 dark:border-slate-800 text-xs">
                <div className="font-semibold text-slate-800 dark:text-slate-100">{c.name}</div>
                <div className="text-slate-500 dark:text-slate-400 mt-0.5">{c.explanation}</div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-amber-500 font-medium">{result.disclaimer}</p>
        </div>
      )}
    </div>
  );
}
