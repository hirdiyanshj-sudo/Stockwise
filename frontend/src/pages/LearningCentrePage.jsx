import React, { useEffect, useState } from "react";
import { BookOpen, CheckCircle2 } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function LearningCentrePage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);
  const [tab, setTab] = useState("topics");

  const load = async () => {
    const res = await api.get("/learning/topics");
    setData(res);
    if (!selectedTopic && res.topics?.length) {
      setSelectedTopic(res.topics[0]);
    } else if (selectedTopic) {
      const updated = res.topics?.find((t) => t.slug === selectedTopic.slug);
      if (updated) setSelectedTopic(updated);
    }
  };

  useEffect(() => {
    load();
  }, [user]);

  const submitQuiz = async () => {
    if (!selectedTopic) return;
    const qs = selectedTopic.quiz || [];
    let score = 0;
    qs.forEach((q, idx) => {
      if (quizAnswers[idx] === q.answer_index) score += 1;
    });
    setQuizResult({ score, total: qs.length });
    if (user) {
      await api.post("/learning/progress", {
        topic_slug: selectedTopic.slug,
        completed: true,
        quiz_score: score,
        quiz_total: qs.length,
      });
      load();
    }
  };

  const markComplete = async (slug) => {
    if (!user) return;
    await api.post("/learning/progress", { topic_slug: slug, completed: true });
    load();
  };

  const pct = data?.total_topics ? Math.round((data.completed_count / data.total_topics) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-emerald-500" />
            StockWise Learning Centre
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            20 beginner-friendly lessons on Indian stock markets, NSE/BSE examples, financial ratios, glossary, and interactive quizzes.
          </p>
        </div>
        <div className="card-surface px-4 py-2 text-xs">
          Progress: <strong className="text-emerald-500">{data?.completed_count || 0} / {data?.total_topics || 20}</strong> ({pct}%)
        </div>
      </div>

      <div className="flex gap-2">
        <button onClick={() => setTab("topics")} className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${tab === "topics" ? "bg-emerald-600 text-white border-emerald-600" : "bg-white dark:bg-navy-900 border-slate-200 dark:border-slate-800"}`}>
          Tutorials & Quizzes (20)
        </button>
        <button onClick={() => setTab("glossary")} className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${tab === "glossary" ? "bg-emerald-600 text-white border-emerald-600" : "bg-white dark:bg-navy-900 border-slate-200 dark:border-slate-800"}`}>
          Indian Market Glossary
        </button>
      </div>

      {tab === "glossary" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(data?.glossary || []).map((g) => (
            <div key={g.term} className="card-surface p-4 text-xs space-y-1">
              <div className="font-bold text-sm text-emerald-500">{g.term}</div>
              <div className="text-slate-600 dark:text-slate-300 leading-relaxed">{g.definition}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card-surface p-3 max-h-[640px] overflow-y-auto space-y-1">
            {(data?.topics || []).map((t) => (
              <button
                key={t.slug}
                onClick={() => {
                  setSelectedTopic(t);
                  setQuizAnswers({});
                  setQuizResult(null);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-xs flex items-center justify-between transition ${
                  selectedTopic?.slug === t.slug
                    ? "bg-emerald-500/15 text-emerald-500 font-semibold"
                    : "hover:bg-slate-100 dark:hover:bg-navy-850"
                }`}
              >
                <div>
                  <div>{t.title}</div>
                  <div className="text-[10px] text-slate-400">{t.category} • {t.read_time}</div>
                </div>
                {t.progress?.completed && <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />}
              </button>
            ))}
          </div>

          {selectedTopic && (
            <div className="lg:col-span-2 card-surface p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-medium">{selectedTopic.category}</span>
                  <h2 className="text-xl font-bold mt-2">{selectedTopic.title}</h2>
                </div>
                {user && !selectedTopic.progress?.completed && (
                  <button onClick={() => markComplete(selectedTopic.slug)} className="btn-secondary text-xs">
                    Mark Completed
                  </button>
                )}
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{selectedTopic.explanation}</p>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-navy-850 border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                <div className="font-bold text-emerald-500">Indian Market Example</div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{selectedTopic.indian_example}</p>
              </div>

              <div>
                <div className="text-xs font-bold mb-2">Key Takeaways</div>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {(selectedTopic.takeaways || []).map((k, i) => <li key={i}>{k}</li>)}
                </ul>
              </div>

              {/* Quiz */}
              {(selectedTopic.quiz || []).length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="text-sm font-bold">Quick Knowledge Check</div>
                  {selectedTopic.quiz.map((q, qIdx) => (
                    <div key={qIdx} className="space-y-2 text-xs">
                      <div className="font-medium">{q.question}</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, oIdx) => (
                          <button
                            key={oIdx}
                            onClick={() => setQuizAnswers({ ...quizAnswers, [qIdx]: oIdx })}
                            className={`p-2.5 rounded-lg border text-left transition ${
                              quizAnswers[qIdx] === oIdx
                                ? "bg-emerald-500/15 border-emerald-500 text-emerald-500 font-semibold"
                                : "bg-slate-50 dark:bg-navy-850 border-slate-200 dark:border-slate-800"
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center gap-3">
                    <button onClick={submitQuiz} className="btn-primary text-xs">Submit Quiz</button>
                    {quizResult && (
                      <span className="text-xs font-semibold text-emerald-500">
                        Score: {quizResult.score} / {quizResult.total} {user ? "(Progress saved)" : "(Sign in to save progress)"}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
