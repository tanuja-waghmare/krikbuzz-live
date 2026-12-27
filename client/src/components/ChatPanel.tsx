
import { useEffect, useRef, useState } from "react";

const API =
  import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";

const WS =
  import.meta.env.VITE_WS_URL ?? "ws://localhost:3000/ws";

type ChatMessage = {
  id: string;
  userId: string;
  name: string;
  text: string;
  createdAt: string;
};

type ChatPanelProps = {
  matchId: string;
  token: string;
  userId: string;
  userName: string;
};

function ChatPanel({
  matchId,
  token,
  userId,
  userName,
}: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState("");
  const [connection, setConnection] = useState("Connecting");

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Add a message without creating duplicates.
  function addMessage(newMessage: ChatMessage) {
    setMessages((previous) => {
      if (previous.some((item) => item.id === newMessage.id)) {
        return previous;
      }

      return [...previous, newMessage].slice(-100);
    });
  }

  // Load previously saved chat messages.
  useEffect(() => {
    let active = true;

    async function loadChatHistory() {
      setHistoryLoading(true);
      setError("");

      try {
        const response = await fetch(
          `${API}/matches/${matchId}/chat`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error ?? "Unable to load chat history."
          );
        }

        if (active) {
          setMessages(data.messages ?? []);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load chat history."
          );
        }
      } finally {
        if (active) {
          setHistoryLoading(false);
        }
      }
    }

    setMessages([]);
    loadChatHistory();

    return () => {
      active = false;
    };
  }, [matchId, token]);

  // Automatically scroll to the newest message.
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages]);

  // WebSocket connection with automatic reconnection.
  useEffect(() => {
    let active = true;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout>;
    let reconnectDelay = 1000;

    setConnection("Connecting");

    function connect() {
      if (!active) return;

      socket = new WebSocket(
        `${WS}?matchId=${encodeURIComponent(matchId)}&since=0`
      );

      socket.onopen = () => {
        if (!active) return;

        setConnection("Connected");
        reconnectDelay = 1000;
      };

      socket.onmessage = (event) => {
        if (!active) return;

        try {
          const data = JSON.parse(event.data);

          if (data.type !== "chat") return;

          const newMessage: ChatMessage = {
            id: data.id,
            userId: data.userId,
            name: data.name,
            text: data.text,
            createdAt: data.createdAt,
          };

          addMessage(newMessage);
        } catch {
          console.error("Could not process chat message.");
        }
      };

      socket.onerror = () => {
        socket?.close();
      };

      socket.onclose = () => {
        if (!active) return;

        setConnection("Reconnecting");

        reconnectTimer = setTimeout(connect, reconnectDelay);
        reconnectDelay = Math.min(reconnectDelay * 2, 10000);
      };
    }

    connect();

    return () => {
      active = false;
      clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [matchId]);

  async function sendMessage(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const text = message.trim();

    if (!text || loading) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API}/matches/${matchId}/chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ text }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 422) {
          throw new Error(
            "Your message was blocked by AI moderation."
          );
        }

        if (response.status === 429) {
          throw new Error(
            "Message limit reached. Wait a few seconds."
          );
        }

        if (response.status === 503) {
          throw new Error(
            "AI moderation is temporarily unavailable."
          );
        }

        throw new Error(
          data.error ?? "Could not send message."
        );
      }

      const sentMessage: ChatMessage = {
        id: data.message.id,
        userId: data.message.userId,
        name: data.message.name ?? data.message.user?.name ?? userName,
        text: data.message.text,
        createdAt: data.message.createdAt,
      };

      addMessage(sentMessage);
      setMessage("");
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

  const isConnected = connection === "Connected";

  return (
    <section className="card chat-card">
      <div className="chat-heading">
        <div>
          <span className="chat-eyebrow">COMMUNITY</span>
          <h2 className="card-title">Fan chat</h2>
          <p className="muted">
            Share your reactions with other cricket fans.
          </p>
        </div>

        <div className={`chat-status ${isConnected ? "online" : ""}`}>
          <span className="chat-status-dot" />
          {connection}
        </div>
      </div>

      <div
        className="chat-messages"
        aria-label="Match chat messages"
        aria-live="polite"
        aria-relevant="additions"
      >
        {historyLoading ? (
          <div className="chat-empty">
            <strong>Loading chat history...</strong>
          </div>
        ) : messages.length === 0 ? (
          <div className="chat-empty">
            <div className="chat-empty-icon">💬</div>
            <strong>No messages yet</strong>
            <p>Be the first fan to start the conversation!</p>
          </div>
        ) : (
          messages.map((item) => {
            const isOwnMessage = item.userId === userId;

            return (
              <div
                className={`chat-message ${
                  isOwnMessage
                    ? "own-message"
                    : "other-message"
                }`}
                key={item.id}
              >
                <div className="chat-avatar">
                  {(isOwnMessage ? userName : item.name)
                    .charAt(0)
                    .toUpperCase()}
                </div>

                <div className="chat-message-content">
                  <div className="chat-message-meta">
                    <strong>
                      {isOwnMessage ? "You" : item.name}
                    </strong>

                    <span>
                      {new Date(
                        item.createdAt
                      ).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>

                  <div className="chat-bubble">
                    {item.text}
                  </div>
                </div>
              </div>
            );
          })
        )}

        <div ref={messagesEndRef} />
      </div>

      {error && (
        <div
          className="notice error chat-error"
          role="alert"
        >
          {error}
        </div>
      )}

      <form
        className="chat-composer"
        onSubmit={sendMessage}
      >
        <div className="chat-input-wrapper">
          <textarea
            id="chat-message"
            value={message}
            onChange={(event) =>
              setMessage(event.target.value)
            }
            placeholder="Share your match reaction..."
            maxLength={500}
            rows={2}
            disabled={loading}
            aria-label="Your chat message"
          />

          <span className="chat-character-count">
            {message.length}/500
          </span>
        </div>

        <button
          type="submit"
          className="btn btn-primary chat-send-button"
          disabled={loading || !message.trim()}
        >
          {loading ? "Sending..." : "Send message →"}
        </button>
      </form>

      <p className="chat-footer-note">
        <span>🛡️</span> Messages are protected by AI moderation.
      </p>
    </section>
  );
}

export default ChatPanel;
