
import { useEffect, useState } from "react";
import AuthPanel from "./components/AuthPanel";
import PredictionPanel from "./components/PredictionPanel";
import LeaderboardPanel from "./components/LeaderboardPanel";
import ChatPanel from "./components/ChatPanel";
import AskMatchPanel from "./components/AskMatchPanel";
import MatchSummaryPanel from "./components/MatchSummaryPanel";
import "./App.css";

const API =
  import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";

const WS =
  import.meta.env.VITE_WS_URL ?? "ws://localhost:3000/ws";

type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: "FAN" | "ADMIN";
};

type Match = {
  id: string;
  name: string;
  status: string;
};

type Ball = {
  id: string;
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  runs: number;
  extras: number;
  wicket: boolean;
  legalDelivery: boolean;
  commentary: string | null;
};

type InningsScore = {
  innings: number;
  runs: number;
  wickets: number;
  overs: string;
  legalBalls: number;
  runRate: number;
};

type MatchCache = {
  matches: Match[];
  score: InningsScore[];
  balls: Ball[];
  lastSeq: number;
  savedAt: number;
};

function getMatchCache(matchId: string): MatchCache | null {
  try {
    const saved = localStorage.getItem(
      `krikbuzz-match-${matchId}`
    );

    if (!saved) return null;

    return JSON.parse(saved) as MatchCache;
  } catch {
    return null;
  }
}

// Restore the saved user safely after a page refresh.
function getSavedUser(): AuthUser | null {
  try {
    const saved = localStorage.getItem("krikbuzz-user");

    if (!saved) return null;

    const parsed = JSON.parse(saved) as AuthUser;

    if (
      !parsed.id ||
      !parsed.name ||
      !parsed.email ||
      !["FAN", "ADMIN"].includes(parsed.role)
    ) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function App() {
  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem("krikbuzz-token");
  });

  const [user, setUser] = useState<AuthUser | null>(() => {
    return getSavedUser();
  });

  const [matches, setMatches] = useState<Match[]>([]);

  const [matchId, setMatchId] = useState(() => {
    return (
      localStorage.getItem("krikbuzz-selected-match") ||
      "demo"
    );
  });

  const [score, setScore] = useState<InningsScore[]>([]);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connection, setConnection] = useState("Connecting");

  const selectedMatch = matches.find(
    (match) => match.id === matchId
  );

  const isCompleted = selectedMatch?.status === "COMPLETED";
  const currentScore = score[score.length - 1];

  const legalBalls = currentScore?.legalBalls ?? 0;
  const currentInnings = currentScore?.innings ?? 1;

  const currentOver =
    Math.floor(legalBalls / 6) +
    (legalBalls % 6 === 0 ? 0 : 1);

  // Persist the selected match.
  useEffect(() => {
    localStorage.setItem("krikbuzz-selected-match", matchId);
  }, [matchId]);

  // Match loading and WebSocket connection.
  useEffect(() => {
    let active = true;
    let socket: WebSocket | null = null;

    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let reconnectDelay = 1000;
    let lastSeq = 0;
    let recovering = false;

    let matchesCache: Match[] = [];
    let scoreCache: InningsScore[] = [];
    let ballsCache: Ball[] = [];

    function saveCache() {
      try {
        const cache: MatchCache = {
          matches: matchesCache,
          score: scoreCache,
          balls: ballsCache.slice(-50),
          lastSeq,
          savedAt: Date.now(),
        };

        localStorage.setItem(
          `krikbuzz-match-${matchId}`,
          JSON.stringify(cache)
        );
      } catch (err) {
        console.warn(
          "Could not save offline match data.",
          err
        );
      }
    }

    function loadCachedData() {
      const cached = getMatchCache(matchId);

      if (!cached) return false;

      matchesCache = cached.matches ?? [];
      scoreCache = cached.score ?? [];
      ballsCache = cached.balls ?? [];

      lastSeq = Math.max(
        cached.lastSeq ?? 0,
        ...ballsCache.map((ball) => ball.seq)
      );

      setMatches(matchesCache);
      setScore(scoreCache);
      setBalls(ballsCache);
      setLoading(false);

      return true;
    }

    async function loadMatchData() {
      const hasCachedData = loadCachedData();

      try {
        const [
          matchesResponse,
          scoreResponse,
          ballsResponse,
        ] = await Promise.all([
          fetch(`${API}/matches`),
          fetch(`${API}/matches/${matchId}/scoreboard`),
          fetch(`${API}/matches/${matchId}/balls?since=0`),
        ]);

        if (
          !matchesResponse.ok ||
          !scoreResponse.ok ||
          !ballsResponse.ok
        ) {
          throw new Error("Could not load match data.");
        }

        const matchData: Match[] =
          await matchesResponse.json();

        const scoreData = await scoreResponse.json();
        const ballData = await ballsResponse.json();

        if (!active) return;

        matchesCache = matchData;
        scoreCache = scoreData.innings ?? [];

        const serverBalls: Ball[] = ballData.balls ?? [];

        // Merge cached and server deliveries without duplicates.
        const mergedBalls = new Map<number, Ball>();

        for (const ball of ballsCache) {
          mergedBalls.set(ball.seq, ball);
        }

        for (const ball of serverBalls) {
          const previous = mergedBalls.get(ball.seq);

          mergedBalls.set(ball.seq, {
            ...previous,
            ...ball,
            commentary:
              ball.commentary ??
              previous?.commentary ??
              null,
          });
        }

        ballsCache = Array.from(mergedBalls.values())
          .sort((a, b) => a.seq - b.seq)
          .slice(-50);

        lastSeq = Math.max(
          lastSeq,
          ...serverBalls.map((ball) => ball.seq)
        );

        setMatches(matchesCache);
        setScore(scoreCache);
        setBalls(ballsCache);
        setError("");

        saveCache();
      } catch (err) {
        if (!active) return;

        if (hasCachedData) {
          setConnection("Offline");
          setError("");
        } else {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load match data."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    function scheduleReconnect() {
      if (!active || !navigator.onLine) return;

      const latestMatch = matchesCache.find(
        (match) => match.id === matchId
      );

      if (latestMatch?.status === "COMPLETED") {
        setConnection("Completed");
        return;
      }

      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }

      reconnectTimer = setTimeout(() => {
        reconnectTimer = undefined;
        connectWebSocket();
      }, reconnectDelay);

      reconnectDelay = Math.min(
        reconnectDelay * 2,
        10000
      );
    }

    function connectWebSocket() {
      if (!active || !navigator.onLine) return;

      if (
        socket &&
        socket.readyState !== WebSocket.CLOSED
      ) {
        return;
      }

      try {
        const ws = new WebSocket(
          `${WS}?matchId=${encodeURIComponent(matchId)}&since=${lastSeq}`
        );

        socket = ws;

        ws.onopen = () => {
          if (!active || socket !== ws) return;

          setConnection("Live");
          reconnectDelay = 1000;
        };

        ws.onmessage = (event) => {
          if (!active || socket !== ws) return;

          try {
            const data = JSON.parse(event.data);

            if (data.type === "ball") {
              const newBall = data as Ball;

              if (newBall.seq > lastSeq) {
                lastSeq = newBall.seq;

                ballsCache = [
                  ...ballsCache.filter(
                    (ball) => ball.seq !== newBall.seq
                  ),
                  newBall,
                ]
                  .sort((a, b) => a.seq - b.seq)
                  .slice(-50);

                setBalls(ballsCache);
                saveCache();

                fetch(
                  `${API}/matches/${matchId}/scoreboard`
                )
                  .then((response) => {
                    if (!response.ok) {
                      throw new Error(
                        "Scoreboard refresh failed."
                      );
                    }

                    return response.json();
                  })
                  .then((result) => {
                    if (!active) return;

                    scoreCache = result.innings ?? [];
                    setScore(scoreCache);
                    saveCache();
                  })
                  .catch(() => {
                    // Keep the previously cached scoreboard.
                  });
              }
            }

            if (data.type === "commentary") {
              ballsCache = ballsCache.map((ball) =>
                ball.seq === data.seq
                  ? {
                      ...ball,
                      commentary: data.commentary,
                    }
                  : ball
              );

              setBalls(ballsCache);
              saveCache();
            }
          } catch {
            console.error(
              "Could not process WebSocket message."
            );
          }
        };

        ws.onclose = () => {
          if (socket !== ws) return;

          socket = null;

          if (!active) return;

          setConnection(
            navigator.onLine
              ? "Reconnecting"
              : "Offline"
          );

          scheduleReconnect();
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        setConnection("Offline");
        scheduleReconnect();
      }
    }

    async function recoverConnection() {
      if (!active || recovering) return;

      recovering = true;

      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
      }

      setConnection("Reconnecting");

      await loadMatchData();

      if (!active) {
        recovering = false;
        return;
      }

      const latestMatch = matchesCache.find(
        (match) => match.id === matchId
      );

      if (latestMatch?.status === "COMPLETED") {
        setConnection("Completed");
      } else if (navigator.onLine) {
        connectWebSocket();
      }

      recovering = false;
    }

    async function start() {
      setLoading(true);

      setConnection(
        navigator.onLine ? "Connecting" : "Offline"
      );

      await loadMatchData();

      if (!active) return;

      const latestMatch = matchesCache.find(
        (match) => match.id === matchId
      );

      if (latestMatch?.status === "COMPLETED") {
        setConnection("Completed");
      } else if (navigator.onLine) {
        connectWebSocket();
      } else {
        setConnection("Offline");
      }
    }

    function handleOnline() {
      if (!active) return;

      recoverConnection();
    }

    function handleOffline() {
      if (!active) return;

      setConnection("Offline");

      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
      }

      const oldSocket = socket;
      socket = null;

      oldSocket?.close();
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    start();

    return () => {
      active = false;

      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);

      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }

      const oldSocket = socket;
      socket = null;

      oldSocket?.close();
    };
  }, [matchId]);

  // Save authentication after successful login.
  function handleAuthSuccess(
    newToken: string,
    newUser: AuthUser
  ) {
    localStorage.setItem("krikbuzz-token", newToken);
    localStorage.setItem(
      "krikbuzz-user",
      JSON.stringify(newUser)
    );

    setToken(newToken);
    setUser(newUser);
  }

  // Clear authentication on logout.
  function handleLogout() {
    localStorage.removeItem("krikbuzz-token");
    localStorage.removeItem("krikbuzz-user");

    setToken(null);
    setUser(null);
  }

  // If token or user is missing, show login.
  if (!user || !token) {
    return (
      <main className="app">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark">K</div>
            <span>Krikbuzz Live</span>
          </div>
        </header>

        <section className="page-heading">
          <h1>Welcome to Krikbuzz Live</h1>
          <p>
            Sign in to participate in the live cricket experience.
          </p>
        </section>

        <div style={{ maxWidth: 460, margin: "30px auto" }}>
          <AuthPanel onAuthSuccess={handleAuthSuccess} />
        </div>
      </main>
    );
  }

  return (
    <main className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">K</div>
          <span>Krikbuzz Live</span>
        </div>

        <div className="header-actions">
          <span className="muted">
            {user.name} · {user.role}
          </span>

          <button
            className="btn btn-secondary"
            onClick={handleLogout}
          >
            Logout
          </button>

          <span
            className="live-label"
            style={{
              color: isCompleted ? "#64748b" : "#dc2626",
            }}
          >
            <span
              className="live-dot"
              style={{
                background: isCompleted
                  ? "#64748b"
                  : "#ef4444",
                animation: isCompleted ? "none" : undefined,
              }}
            />

            {isCompleted
              ? "COMPLETED"
              : connection.toUpperCase()}
          </span>
        </div>
      </header>

      <section className="page-heading">
        <h1>Live Cricket Centre</h1>
        <p>Every ball. Every moment. All in real time.</p>
      </section>

      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="card empty-state">
          Loading match data...
        </div>
      ) : (
        <div className="dashboard-grid">
          <section className="main-column">
            <div className="match-banner">
              <div className="match-meta">
                <span>
                  {isCompleted
                    ? "MATCH COMPLETED"
                    : "LIVE MATCH"}
                </span>

                <span>
                  {selectedMatch?.name ?? "Demo Match"}
                </span>
              </div>

              <div className="team-score">
                <div>
                  <div className="team-name">
                    DEMO TEAM
                  </div>

                  <div className="score">
                    {currentScore
                      ? `${currentScore.runs}/${currentScore.wickets}`
                      : "0/0"}
                  </div>

                  <div className="score-details">
                    {currentScore?.overs ?? "0.0"} overs
                  </div>
                </div>

                <div className="vs">VS</div>

                <div style={{ textAlign: "right" }}>
                  <div className="team-name">
                    OPPONENT
                  </div>

                  <div className="score">
                    Yet to bat
                  </div>

                  <div className="score-details">
                    Second innings
                  </div>
                </div>
              </div>

              <div className="match-status">
                {isCompleted
                  ? "Innings completed. No more deliveries are being generated."
                  : currentScore
                    ? `Innings ${currentScore.innings} • Live scoring`
                    : "Waiting for the first delivery"}
              </div>
            </div>

            <div className="stat-grid">
              <div className="stat">
                <div className="stat-label">
                  Run Rate
                </div>

                <div className="stat-value">
                  {currentScore?.runRate?.toFixed(2) ?? "0.00"}
                </div>
              </div>

              <div className="stat">
                <div className="stat-label">
                  Wickets
                </div>

                <div className="stat-value">
                  {currentScore?.wickets ?? 0}
                </div>
              </div>

              <div className="stat">
                <div className="stat-label">
                  Legal Balls
                </div>

                <div className="stat-value">
                  {currentScore?.legalBalls ?? 0}
                </div>
              </div>
            </div>

            <MatchSummaryPanel matchId={matchId} />

            <div className="card">
              <h2 className="card-title">
                Ball-by-ball commentary
              </h2>

              {balls.length === 0 ? (
                <div className="empty-state">
                  No deliveries yet.
                </div>
              ) : (
                <div className="ball-list">
                  {[...balls].reverse().map((ball) => (
                    <div
                      className="ball-item"
                      key={ball.id}
                    >
                      <div className="ball-number">
                        {ball.wicket
                          ? "W"
                          : ball.extras > 0
                            ? `${ball.extras}E`
                            : ball.runs}
                      </div>

                      <div className="ball-info">
                        <strong>
                          Over {ball.over + 1}.{ball.ballInOver} ·{" "}
                          {ball.wicket
                            ? "Wicket"
                            : ball.extras > 0
                              ? "Extra"
                              : `${ball.runs} run(s)`}
                        </strong>

                        <p>
                          {ball.commentary ??
                            "Generating AI commentary..."}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <aside className="side-column">
            <div className="card">
              <h2 className="card-title">
                Match selection
              </h2>

              <div className="form-stack">
                <select
                  id="match-selection"
                  name="matchId"
                  value={matchId}
                  onChange={(event) => {
                    const selectedId = event.target.value;

                    localStorage.setItem(
                      "krikbuzz-selected-match",
                      selectedId
                    );

                    setMatchId(selectedId);
                  }}
                  aria-label="Select match"
                >
                  {matches.map((match) => (
                    <option
                      key={match.id}
                      value={match.id}
                    >
                      {match.name} ({match.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <PredictionPanel
              matchId={matchId}
              token={token}
              currentInnings={currentInnings}
              currentOver={currentOver}
              matchCompleted={isCompleted}
            />

            <LeaderboardPanel matchId={matchId} />

            <div className="card">
              <h2 className="card-title">
                Account information
              </h2>

              <div className="list-row">
                <span>Name</span>
                <strong>{user.name}</strong>
              </div>

              <div className="list-row">
                <span>Email</span>
                <strong>{user.email}</strong>
              </div>

              <div className="list-row">
                <span>Role</span>
                <strong>{user.role}</strong>
              </div>
            </div>

            <div className="card feature-card connection-card">
              <div className="connection-heading">
                <div>
                  <span className="connection-eyebrow">
                    REAL-TIME STATUS
                  </span>

                  <h2 className="card-title">
                    Live Connection
                  </h2>
                </div>

                <span
                  className={`connection-indicator ${
                    !isCompleted && connection === "Live"
                      ? "connection-online"
                      : ""
                  }`}
                >
                  <span />
                  {isCompleted ? "Stopped" : connection}
                </span>
              </div>

              <div className="list-row">
                <span>WebSocket</span>
                <strong>
                  {isCompleted
                    ? "Stopped"
                    : connection}
                </strong>
              </div>

              <div className="list-row">
                <span>Latest sequence</span>
                <strong>
                  {balls[balls.length - 1]?.seq ?? 0}
                </strong>
              </div>

              <p className="muted connection-description">
                Live deliveries are received automatically.
                Reconnection uses the last received sequence number.
              </p>
            </div>
          </aside>
        </div>
      )}

      <div className="feature-sections">
        <ChatPanel
          matchId={matchId}
          token={token}
          userId={user.id}
          userName={user.name}
        />

        <AskMatchPanel
          matchId={matchId}
          token={token}
        />
      </div>

      <footer
        className="muted"
        style={{
          textAlign: "center",
          padding: 24,
        }}
      >
        Krikbuzz Live · Real-time cricket experience
      </footer>
    </main>
  );
}

export default App;
