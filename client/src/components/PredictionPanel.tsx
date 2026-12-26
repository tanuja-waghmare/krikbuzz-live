
import { useEffect, useState } from "react";

const API =
  import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";

type PredictionPanelProps = {
  matchId: string;
  token: string;
  currentInnings: number;
  currentOver: number;
  matchCompleted: boolean;
};

const predictionOptions = [
  {
    value: "0-5",
    title: "0–5",
    subtitle: "Low scoring",
    emoji: "🛡️",
  },
  {
    value: "6-10",
    title: "6–10",
    subtitle: "Steady over",
    emoji: "🏏",
  },
  {
    value: "11+",
    title: "11+",
    subtitle: "High scoring",
    emoji: "🔥",
  },
] as const;

type PredictionBucket = (typeof predictionOptions)[number]["value"];

function PredictionPanel({
  matchId,
  token,
  currentInnings,
  currentOver,
  matchCompleted,
}: PredictionPanelProps) {
  const [bucket, setBucket] = useState<PredictionBucket>("6-10");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "">("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Reset the local confirmation when the match or over changes.
  useEffect(() => {
    setMessage("");
    setMessageType("");
    setSubmitted(false);
    setBucket("6-10");
  }, [matchId, currentInnings, currentOver]);

  async function submitPrediction(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (loading || submitted || matchCompleted) return;

    setLoading(true);
    setMessage("");
    setMessageType("");

    try {
      const response = await fetch(
        `${API}/matches/${matchId}/predictions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            innings: currentInnings,
            over: currentOver,
            bucket,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Prediction failed.");
      }

      setSubmitted(true);
      setMessage("Your prediction is locked in. Good luck!");
      setMessageType("success");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Something went wrong."
      );
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card prediction-card">
      <div className="prediction-heading">
        <div>
          <span className="prediction-eyebrow">MAKE YOUR CALL</span>
          <h2 className="card-title">Predict the next over</h2>
        </div>
        <span className="prediction-icon">🎯</span>
      </div>

      <p className="muted">
        How many runs do you think will be scored in the next over?
      </p>

      <div className="prediction-over">
        <span>INNINGS {currentInnings}</span>
        <span>OVER {currentOver + 1}</span>
      </div>

      {matchCompleted ? (
        <div className="notice">
          This match is completed. Predictions are closed.
        </div>
      ) : (
        <form className="prediction-form" onSubmit={submitPrediction}>
          <p className="prediction-label">SELECT YOUR PREDICTION</p>

          <div className="prediction-options">
            {predictionOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`prediction-option ${
                  bucket === option.value ? "selected" : ""
                }`}
                onClick={() => setBucket(option.value)}
                disabled={loading || submitted}
                aria-pressed={bucket === option.value}
              >
                <span className="prediction-emoji">{option.emoji}</span>
                <strong>{option.title}</strong>
                <span className="prediction-subtitle">
                  {option.subtitle}
                </span>
                {bucket === option.value && (
                  <span className="prediction-check">✓</span>
                )}
              </button>
            ))}
          </div>

          <button
            type="submit"
            className="btn btn-primary prediction-submit"
            disabled={loading || submitted}
          >
            {loading
              ? "Submitting prediction..."
              : submitted
                ? "✓ Prediction submitted"
                : "Lock in prediction →"}
          </button>

          {message && (
            <div
              className={`notice prediction-message ${messageType}`}
              role="status"
              aria-live="polite"
            >
              {message}
            </div>
          )}

          {!submitted && !message && (
            <p className="prediction-hint">
              Your prediction locks once the over begins.
            </p>
          )}
        </form>
      )}
    </div>
  );
}

export default PredictionPanel;
