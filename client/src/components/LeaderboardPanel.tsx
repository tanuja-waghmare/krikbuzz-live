
import { useEffect, useState } from "react";

const API =
  import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";

type LeaderboardEntry = {
  rank: number;
  userId: string;
  name: string;
  points: number;
};

type LeaderboardPanelProps = {
  matchId: string;
};

function LeaderboardPanel({ matchId }: LeaderboardPanelProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadLeaderboard() {
      try {
        const response = await fetch(
          `${API}/matches/${matchId}/leaderboard`
        );

        if (!response.ok) {
          throw new Error("Could not load leaderboard.");
        }

        const data = await response.json();

        if (active) {
          setEntries(data.leaderboard ?? []);
          setError("");
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    setLoading(true);
    loadLeaderboard();

    const interval = setInterval(loadLeaderboard, 5000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [matchId]);

  return (
    <div className="card">
      <h2 className="card-title">Prediction leaderboard</h2>

      <p className="muted">
        Rankings based on points earned from over predictions.
      </p>

      {loading ? (
        <div className="empty-state">Loading leaderboard...</div>
      ) : error ? (
        <div className="notice error">{error}</div>
      ) : entries.length === 0 ? (
        <div className="empty-state">
          No predictions have been scored yet.
        </div>
      ) : (
        <div className="leaderboard-list">
          {entries.map((entry) => (
            <div className="list-row" key={entry.userId}>
              <div>
                <strong>
                  #{entry.rank} {entry.name}
                </strong>
              </div>

              <strong>{entry.points} pts</strong>
            </div>
          ))}
        </div>
      )}

      <p className="muted">
        Rankings refresh automatically every 5 seconds.
      </p>
    </div>
  );
}

export default LeaderboardPanel;
