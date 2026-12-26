
import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import { createServer } from "http";

import authRoutes from "./routes/auth.js";
import matchRoutes from "./routes/matches.js";
import { setupWebSocket } from "./websocket.js";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Security middleware
app.use(helmet());

// Allow local development, preview, and deployed frontend.
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:4173",
  process.env.CLIENT_URL,
].filter((origin): origin is string => Boolean(origin));

app.use(
  cors({
    origin: allowedOrigins,
  })
);

app.use(express.json());

// Health check
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
  });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);

// Create HTTP server
const server = createServer(app);

// Attach WebSocket server
setupWebSocket(server);

// Start server
server.listen(PORT, () => {
  console.log(`Krikbuzz Live API running on port ${PORT}`);
  console.log(`WebSocket server running on port ${PORT}/ws`);
});
