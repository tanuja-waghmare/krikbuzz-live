
import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "http";
import { prisma } from "./db.js";

type BallEvent = {
  seq: number;
};

type ClientState = {
  initializing: boolean;
  lastSentSeq: number;
  pending: Array<{ seq: number; data: string }>;
};

type ChatMessage = {
  id: string;
  userId: string;
  name: string;
  text: string;
  createdAt: Date | string;
};

type CommentaryEvent = {
  seq: number;
  commentary: string;
};

export const clients = new Map<string, Set<WebSocket>>();

const clientStates = new WeakMap<WebSocket, ClientState>();

// Send ball events in sequence order and prevent duplicates.
function sendEvent(socket: WebSocket, seq: number, data: string) {
  const state = clientStates.get(socket);

  if (!state || socket.readyState !== WebSocket.OPEN) return;
  if (seq <= state.lastSentSeq) return;

  socket.send(data);
  state.lastSentSeq = seq;
}

// Broadcast non-sequenced events such as chat and commentary.
function broadcastToMatch(matchId: string, data: string) {
  const matchClients = clients.get(matchId);

  if (!matchClients) return;

  for (const client of matchClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  }
}

export function setupWebSocket(server: Server) {
  const wss = new WebSocketServer({
    server,
    path: "/ws",
  });

  wss.on("connection", async (socket, request) => {
    const url = new URL(request.url ?? "/", "http://localhost");

    const matchId = url.searchParams.get("matchId");
    const sinceParam = url.searchParams.get("since");
    const since = sinceParam === null ? 0 : Number(sinceParam);

    if (
      !matchId ||
      !Number.isSafeInteger(since) ||
      since < 0
    ) {
      socket.close(1008, "Invalid matchId or sequence number");
      return;
    }

    const state: ClientState = {
      initializing: true,
      lastSentSeq: since,
      pending: [],
    };

    clientStates.set(socket, state);

    if (!clients.has(matchId)) {
      clients.set(matchId, new Set());
    }

    clients.get(matchId)!.add(socket);

    socket.on("close", () => {
      clients.get(matchId)?.delete(socket);

      if (clients.get(matchId)?.size === 0) {
        clients.delete(matchId);
      }
    });

    socket.on("error", (error) => {
      console.error("WebSocket client error:", error);
    });

    try {
      // Capture the latest saved ball sequence number.
      const latestBall = await prisma.ball.findFirst({
        where: { matchId },
        orderBy: { seq: "desc" },
        select: { seq: true },
      });

      const highWatermark = latestBall?.seq ?? 0;

      // Fetch every ball missed while the fan was disconnected.
      const missedBalls = await prisma.ball.findMany({
        where: {
          matchId,
          seq: {
            gt: since,
            lte: highWatermark,
          },
        },
        orderBy: { seq: "asc" },
      });

      // Send historical balls first.
      for (const ball of missedBalls) {
        sendEvent(
          socket,
          ball.seq,
          JSON.stringify({
            type: "ball",
            ...ball,
          })
        );
      }

      // Send balls that arrived while replay was running.
      state.pending.sort((a, b) => a.seq - b.seq);

      for (const event of state.pending) {
        sendEvent(socket, event.seq, event.data);
      }

      state.pending = [];
      state.initializing = false;

      console.log(
        `Fan connected to ${matchId}, resumed after seq ${since}`
      );
    } catch (error) {
      console.error("WebSocket replay error:", error);
      socket.close(1011, "Unable to replay match events");
    }
  });

  return wss;
}

// Broadcast a new ball to every fan watching the match.
export function broadcastBall<T extends BallEvent>(
  matchId: string,
  ball: T
) {
  const matchClients = clients.get(matchId);

  if (!matchClients) return;

  const data = JSON.stringify({
    type: "ball",
    ...ball,
  });

  for (const client of matchClients) {
    const state = clientStates.get(client);

    if (!state || client.readyState !== WebSocket.OPEN) {
      continue;
    }

    // Buffer new balls while historical replay is running.
    if (state.initializing) {
      state.pending.push({
        seq: ball.seq,
        data,
      });
    } else {
      sendEvent(client, ball.seq, data);
    }
  }
}

// Broadcast a chat message to every fan watching the match.
export function broadcastChat(
  matchId: string,
  message: ChatMessage
) {
  const data = JSON.stringify({
    type: "chat",
    ...message,
  });

  broadcastToMatch(matchId, data);
}

// Broadcast AI-generated commentary.
export function broadcastCommentary(
  matchId: string,
  data: CommentaryEvent
) {
  const message = JSON.stringify({
    type: "commentary",
    ...data,
  });

  broadcastToMatch(matchId, message);
}
