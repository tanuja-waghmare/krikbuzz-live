
import { useCallback, useEffect, useState } from "react";

const API =
  import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";

type InningsSummary = {
  innings: number;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  boundaries: number;
  extras: number;
};

type MatchSummaryResponse = {
  matchId: string;
  matchName: string;
  status: string;
  innings: InningsSummary[];
  summary: string;
  generatedAt: string;
};

type MatchSummaryPanelProps = {
  matchId: string;
};

export default function MatchSummaryPanel({
  matchId,
}: MatchSummaryPanelProps) {
  const [data, setData] = useState<MatchSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const loadSummary = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `${API}/matches/${matchId}/summary`,
          { signal }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || result.detail || "Could not generate match summary."
          );
        }

        setData(result);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError(err.message);
          setData(null);
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    [matchId]
  );

  useEffect(() => {
    const controller = new AbortController();

    loadSummary(controller.signal);

    return () => controller.abort();
  }, [loadSummary, refreshKey]);

  function handleRegenerate() {
    setRefreshKey((previous) => previous + 1);
  }

  return (
    <section className="card feature-card summary-card">
      <div className="summary-heading">
        <div>
          <span className="summary-eyebrow">POWERED BY AI</span>
          <h2 className="card-title">AI Match Summary</h2>
        </div>

        <span className="summary-icon" aria-hidden="true">
          ✦
        </span>
      </div>

      {loading ? (
        <div className="summary-state" role="status">
          <span className="summary-spinner" />
          <p>Analyzing match data and generating insights...</p>
        </div>
      ) : error ? (
        <div className="summary-error" role="alert">
          <p>{error}</p>
          <button
            className="btn btn-secondary"
            onClick={handleRegenerate}
          >
            Try again
          </button>
        </div>
      ) : data ? (
        <>
          <div className="summary-match-info">
            <strong>{data.matchName}</strong>
            <span
              className={`summary-status ${
                data.status === "COMPLETED" ? "summary-completed" : ""
              }`}
            >
              {data.status}
            </span>
          </div>

          <div className="summary-innings">
            {data.innings.map((innings) => (
              <div
                className="summary-innings-card"
                key={innings.innings}
              >
                <span className="summary-innings-label">
                  INNINGS {innings.innings}
                </span>

                <div className="summary-score">
                  {innings.runs}/{innings.wickets}
                </div>

                <div className="summary-overs">
                  {innings.overs} overs
                </div>

                <div className="summary-stats">
                  <div>
                    <span>Run rate</span>
                    <strong>{innings.runRate.toFixed(2)}</strong>
                  </div>
                  <div>
                    <span>Boundaries</span>
                    <strong>{innings.boundaries}</strong>
                  </div>
                  <div>
                    <span>Extras</span>
                    <strong>{innings.extras}</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="summary-divider" />

          <div className="summary-content">
            <h3>Match analysis</h3>
            <p>{data.summary}</p>
          </div>

          <div className="summary-footer">
            <span>
              Generated{" "}
              {new Date(data.generatedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>

            <button
              className="btn btn-secondary"
              onClick={handleRegenerate}
              disabled={loading}
            >
              ↻ Regenerate Summary
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}
