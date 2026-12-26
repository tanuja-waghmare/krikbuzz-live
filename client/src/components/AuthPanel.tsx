
import { useState } from "react";

const API =
  import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";

type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: "FAN" | "ADMIN";
};

type AuthPanelProps = {
  onAuthSuccess: (token: string, user: AuthUser) => void;
};

function AuthPanel({ onAuthSuccess }: AuthPanelProps) {
  const [isSignup, setIsSignup] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const endpoint = isSignup ? "signup" : "login";

      const body = isSignup
        ? { name, email, password }
        : { email, password };

      const response = await fetch(`${API}/auth/${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Authentication failed.");
      }

      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card">
      <h2 className="card-title">
        {isSignup ? "Create your account" : "Welcome back"}
      </h2>

      <p className="muted">
        {isSignup
          ? "Join Krikbuzz Live and participate in match predictions."
          : "Log in to access predictions, chat and leaderboard."}
      </p>

      <form className="form-stack" onSubmit={handleSubmit}>
        {isSignup && (
          <input
            type="text"
            placeholder="Your name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            minLength={2}
          />
        )}

        <input
          type="email"
          placeholder="Email address"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          minLength={8}
        />

        {error && <div className="notice error">{error}</div>}

        <button
          type="submit"
          className="btn btn-primary"
          disabled={loading}
        >
          {loading
            ? "Please wait..."
            : isSignup
              ? "Create account"
              : "Login"}
        </button>
      </form>

      <p className="muted" style={{ marginTop: 16 }}>
        {isSignup
          ? "Already have an account?"
          : "New to Krikbuzz Live?"}
        {" "}
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setIsSignup(!isSignup);
            setError("");
          }}
        >
          {isSignup ? "Login" : "Sign up"}
        </button>
      </p>
    </div>
  );
}

export default AuthPanel;
