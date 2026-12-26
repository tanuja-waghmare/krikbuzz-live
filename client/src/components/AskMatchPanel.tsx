
import { useState } from "react";

type AskMatchPanelProps = {
  matchId: string;
  token: string;
};

const API =
  import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";

const suggestedQuestions = [
  "What is the current match situation?",
  "How many runs are needed?",
  "Who is performing best?",
  "Summarise the recent deliveries.",
];

export default function AskMatchPanel({
  matchId,
  token,
}: AskMatchPanelProps) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function askQuestion(selectedQuestion?: string) {
    const finalQuestion = (selectedQuestion ?? question).trim();

    if (!finalQuestion || loading) return;

    setQuestion(finalQuestion);
    setLoading(true);
    setError("");
    setAnswer("");

    try {
      const response = await fetch(
        `${API}/matches/${matchId}/ask`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ question: finalQuestion }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to answer your question."
        );
      }

      setAnswer(data.answer);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card ask-match-panel">
      <div className="ask-match-heading">
        <div className="ask-match-icon">✦</div>

        <div>
          <span className="ask-match-eyebrow">AI MATCH INTELLIGENCE</span>
          <h2 className="card-title">Ask the Match AI</h2>
          <p className="muted">
            Your cricket assistant, powered by live match data.
          </p>
        </div>

        <span className="ask-ai-badge">AI</span>
      </div>

      <div className="ask-match-suggestions">
        <p className="ask-match-label">TRY ASKING</p>

        <div className="ask-suggestion-list">
          {suggestedQuestions.map((item) => (
            <button
              type="button"
              className="ask-suggestion"
              key={item}
              onClick={() => {
                setQuestion(item);
                setError("");
              }}
              disabled={loading}
            >
              {item}
              <span>↗</span>
            </button>
          ))}
        </div>
      </div>

      <form
        className="ask-match-form"
        onSubmit={(event) => {
          event.preventDefault();
          void askQuestion();
        }}
      >
        <label htmlFor="match-question">
          Ask your own question
        </label>

        <div className="ask-question-input">
          <textarea
            id="match-question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Ask about the score, performance or match situation..."
            maxLength={300}
            rows={3}
            disabled={loading}
          />

          <span className="ask-character-count">
            {question.length}/300
          </span>
        </div>

        <div className="ask-match-actions">
          <span className="ask-match-hint">
            Answers are based on available match data.
          </span>

          <button
            type="submit"
            className="btn btn-primary ask-submit"
            disabled={loading || !question.trim()}
          >
            {loading ? "Analysing..." : "Ask AI ✦"}
          </button>
        </div>
      </form>

      {loading && (
        <div className="ask-loading" role="status">
          <span className="ask-loading-dot" />
          <span>Analysing match data...</span>
        </div>
      )}

      {error && (
        <div className="notice error ask-error" role="alert">
          {error}
        </div>
      )}

      {answer && !loading && (
        <div className="ask-match-answer" aria-live="polite">
          <div className="ask-answer-heading">
            <span className="ask-answer-icon">✦</span>
            <div>
              <strong>Match AI</strong>
              <span>Analysis complete</span>
            </div>
          </div>

          <p>{answer}</p>
        </div>
      )}

      <p className="ask-match-footer">
        AI responses are informational and grounded in available match data.
      </p>
    </section>
  );
}
