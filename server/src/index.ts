
import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Security and request configuration
app.use(helmet());
app.use(cors({
  origin: "http://localhost:5173",
}));
app.use(express.json());

// Health check endpoint
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
  });
});

// Start the backend server
app.listen(PORT, () => {
  console.log(`Krikbuzz Live API running on http://localhost:${PORT}`);
});
