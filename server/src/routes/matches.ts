
import { Router } from "express";
import { prisma } from "../db.js";
import {
  authenticateToken,
  requireAdmin,
} from "../middleware/auth.js";
import { simulateBall } from "../simulator.js";
import { z } from "zod";
import {
  moderateChatMessage,
  askMatchAI,
  generateMatchSummary,
} from "../ai.js";
import { broadcastChat } from "../websocket.js";

const router = Router();

const runningSimulations = new Set<string>();
const chatRateLimits = new Map<string, number[]>();

// Get all matches
router.get("/", async (_req, res) => {
  try {
    const matches = await prisma.match.findMany({
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json(matches);
  } catch (error) {
    console.error("Fetch matches error:", error);
    return res.status(500).json({
      error: "Unable to fetch matches",
    });
  }
});

// Get ball-by-ball history
router.get("/:id/balls", async (req, res) => {
  try {
    const matchId = String(req.params.id);
    const since = Number(req.query.since ?? 0);

    if (!Number.isSafeInteger(since) || since < 0) {
      return res.status(400).json({
        error: "Invalid sequence number",
      });
    }

    const balls = await prisma.ball.findMany({
      where: {
        matchId,
        seq: { gt: since },
      },
      orderBy: { seq: "asc" },
    });

    return res.status(200).json({ balls });
  } catch (error) {
    console.error("Fetch balls error:", error);
    return res.status(500).json({
      error: "Unable to fetch balls",
    });
  }
});

// Get live scoreboard
router.get("/:id/scoreboard", async (req, res) => {
  try {
    const matchId = String(req.params.id);

    const balls = await prisma.ball.findMany({
      where: { matchId },
      orderBy: { seq: "asc" },
    });

    if (balls.length === 0) {
      return res.status(200).json({
        matchId,
        innings: [],
      });
    }

    const inningsNumbers = [
      ...new Set(balls.map((ball) => ball.innings)),
    ];

    const innings = inningsNumbers.map((inningsNumber) => {
      const inningsBalls = balls.filter(
        (ball) => ball.innings === inningsNumber
      );

      const runs = inningsBalls.reduce(
        (total, ball) => total + ball.runs + ball.extras,
        0
      );

      const wickets = inningsBalls.filter(
        (ball) => ball.wicket
      ).length;

      const legalBalls = inningsBalls.filter(
        (ball) => ball.legalDelivery
      ).length;

      return {
        innings: inningsNumber,
        runs,
        wickets,
        overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
        legalBalls,
        runRate:
          legalBalls === 0
            ? 0
            : Number(((runs / legalBalls) * 6).toFixed(2)),
      };
    });

    return res.status(200).json({
      matchId,
      innings,
    });
  } catch (error) {
    console.error("Scoreboard error:", error);
    return res.status(500).json({
      error: "Unable to calculate scoreboard",
    });
  }
});

// Prediction validation
const predictionSchema = z.object({
  innings: z.number().int().min(1),
  over: z.number().int().min(0),
  bucket: z.enum(["0-5", "6-10", "11+"]),
});

// Submit a prediction
router.post("/:id/predictions", authenticateToken, async (req, res) => {
  try {
    const matchId = String(req.params.id);
    const parsed = predictionSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid prediction data",
      });
    }

    const { innings, over, bucket } = parsed.data;

    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      return res.status(404).json({
        error: "Match not found",
      });
    }

    const overStarted = await prisma.ball.findFirst({
      where: {
        matchId,
        innings,
        over,
      },
    });

    if (overStarted) {
      return res.status(409).json({
        error: "Predictions are locked for this over",
      });
    }

    const prediction = await prisma.prediction.create({
      data: {
        userId: req.user!.id,
        matchId,
        innings,
        over,
        bucket,
      },
    });

    return res.status(201).json({
      message: "Prediction submitted",
      prediction,
    });
  } catch (error) {
    console.error("Prediction error:", error);

    if (
      error instanceof Error &&
      error.message.includes("Unique constraint")
    ) {
      return res.status(409).json({
        error: "You have already predicted for this over",
      });
    }

    return res.status(500).json({
      error: "Unable to submit prediction",
    });
  }
});

// Get prediction leaderboard
router.get("/:id/leaderboard", async (req, res) => {
  try {
    const matchId = String(req.params.id);

    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      return res.status(404).json({
        error: "Match not found",
      });
    }

    const leaderboard = await prisma.prediction.groupBy({
      by: ["userId"],
      where: { matchId },
      _sum: {
        points: true,
      },
      orderBy: {
        _sum: {
          points: "desc",
        },
      },
    });

    const users = await prisma.user.findMany({
      where: {
        id: {
          in: leaderboard.map((entry) => entry.userId),
        },
      },
      select: {
        id: true,
        name: true,
      },
    });

    const userMap = new Map(
      users.map((user) => [user.id, user.name])
    );

    const result = leaderboard.map((entry, index) => ({
      rank: index + 1,
      userId: entry.userId,
      name: userMap.get(entry.userId) ?? "Unknown",
      points: entry._sum.points ?? 0,
    }));

    return res.status(200).json({
      leaderboard: result,
    });
  } catch (error) {
    console.error("Leaderboard error:", error);
    return res.status(500).json({
      error: "Unable to fetch leaderboard",
    });
  }
});

// Start match simulator (admin only)
router.post(
  "/:id/simulate",
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    const matchId = String(req.params.id);

    try {
      const match = await prisma.match.findUnique({
        where: { id: matchId },
      });

      if (!match) {
        return res.status(404).json({
          error: "Match not found",
        });
      }

      if (runningSimulations.has(matchId)) {
        return res.status(409).json({
          error: "Simulator is already running",
        });
      }

      runningSimulations.add(matchId);

      res.status(202).json({
        message: "Match simulator started",
        matchId,
      });

      void runSimulation(matchId);
    } catch (error) {
      console.error("Start simulator error:", error);
      return res.status(500).json({
        error: "Unable to start simulator",
      });
    }
  }
);

// Run simulator in the background
async function runSimulation(matchId: string) {
  while (runningSimulations.has(matchId)) {
    try {
      const shouldContinue = await simulateBall(matchId);

      if (!shouldContinue) {
        runningSimulations.delete(matchId);
        break;
      }
    } catch (error) {
      console.error("Simulator error:", error);
      runningSimulations.delete(matchId);
      break;
    }

    await new Promise((resolve) =>
      setTimeout(resolve, 3000)
    );
  }
}

// Chat validation
const chatSchema = z.object({
  text: z.string().trim().min(1).max(500),
});

// Get previous chat messages
router.get("/:id/chat", authenticateToken, async (req, res) => {
  try {
    const matchId = String(req.params.id);

    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      return res.status(404).json({
        error: "Match not found",
      });
    }

    const messages = await prisma.chatMessage.findMany({
      where: { matchId },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    const chatHistory = messages.reverse().map((item) => ({
      id: item.id,
      userId: item.userId,
      name: item.user.name,
      text: item.text,
      createdAt: item.createdAt,
    }));

    return res.status(200).json({
      messages: chatHistory,
    });
  } catch (error) {
    console.error("Fetch chat history error:", error);
    return res.status(500).json({
      error: "Unable to fetch chat history",
    });
  }
});

// Send chat message
router.post("/:id/chat", authenticateToken, async (req, res) => {
  const matchId = String(req.params.id);
  const parsed = chatSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Message must contain 1-500 characters",
    });
  }

  try {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      return res.status(404).json({
        error: "Match not found",
      });
    }

    const userId = req.user!.id;
    const now = Date.now();

    const recentMessages = (
      chatRateLimits.get(userId) ?? []
    ).filter((timestamp) => now - timestamp < 10_000);

    if (recentMessages.length >= 5) {
      chatRateLimits.set(userId, recentMessages);

      return res.status(429).json({
        error: "Chat rate limit reached. Try again in a few seconds.",
      });
    }

    recentMessages.push(now);
    chatRateLimits.set(userId, recentMessages);

    const allowed = await moderateChatMessage(parsed.data.text);

    if (!allowed) {
      return res.status(422).json({
        error: "Your message was blocked by chat moderation",
      });
    }

    const message = await prisma.chatMessage.create({
      data: {
        userId,
        matchId,
        text: parsed.data.text,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    const chatEvent = {
      id: message.id,
      userId: message.userId,
      name: message.user.name,
      text: message.text,
      createdAt: message.createdAt,
    };

    broadcastChat(matchId, chatEvent);

    return res.status(201).json({
      message: chatEvent,
    });
  } catch (error) {
    console.error("Chat message failed:", error);

    return res.status(500).json({
      error: "Failed to send chat message",
    });
  }
});

// Build a summary without depending on Gemini.
function createFallbackSummary(
  matchName: string,
  status: string,
  innings: Array<{
    innings: number;
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
    boundaries: number;
    extras: number;
  }>,
  keyMoments: Array<{
    seq: number;
    innings: number;
    over: number;
    runs: number;
    wicket: boolean;
    batter: string | null;
    bowler: string | null;
    commentary: string | null;
  }>
): string {
  const inningsText = innings.map((item) => {
    return `Innings ${item.innings}: ${item.runs}/${item.wickets} in ${item.overs} overs. Run rate: ${item.runRate}. Boundaries: ${item.boundaries}. Extras: ${item.extras}.`;
  });

  const momentsText = keyMoments.length
    ? keyMoments.slice(-6).map((moment) => {
        if (moment.wicket) {
          return `Wicket: ${moment.batter ?? "Unknown batter"} dismissed by ${moment.bowler ?? "Unknown bowler"}. ${moment.commentary ?? ""}`;
        }

        return `${moment.batter ?? "Unknown batter"} scored ${moment.runs} runs. ${moment.commentary ?? ""}`;
      })
    : ["No major wickets or boundaries recorded yet."];

  return [
    `Match report: ${matchName}`,
    `Match status: ${status}`,
    ...inningsText,
    "Key moments:",
    ...momentsText,
    "This is a live data-based summary. AI-generated commentary is temporarily unavailable.",
  ].join("\n");
}

// Generate Match Summary
router.get("/:id/summary", async (req, res) => {
  const matchId = String(req.params.id);

  try {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      return res.status(404).json({
        error: "Match not found",
      });
    }

    const balls = await prisma.ball.findMany({
      where: { matchId },
      orderBy: { seq: "asc" },
    });

    if (balls.length === 0) {
      return res.status(400).json({
        error: "No match data available to generate a summary",
      });
    }

    const inningsNumbers = [
      ...new Set(balls.map((ball) => ball.innings)),
    ];

    const innings = inningsNumbers.map((inningsNumber) => {
      const inningsBalls = balls.filter(
        (ball) => ball.innings === inningsNumber
      );

      const runs = inningsBalls.reduce(
        (total, ball) => total + ball.runs + ball.extras,
        0
      );

      const wickets = inningsBalls.filter(
        (ball) => ball.wicket
      ).length;

      const legalBalls = inningsBalls.filter(
        (ball) => ball.legalDelivery
      ).length;

      const boundaries = inningsBalls.filter(
        (ball) => ball.runs === 4 || ball.runs === 6
      ).length;

      const extras = inningsBalls.reduce(
        (total, ball) => total + ball.extras,
        0
      );

      return {
        innings: inningsNumber,
        runs,
        wickets,
        overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
        runRate:
          legalBalls === 0
            ? 0
            : Number(((runs / legalBalls) * 6).toFixed(2)),
        boundaries,
        extras,
      };
    });

    const keyMoments = balls
      .filter(
        (ball) =>
          ball.wicket ||
          ball.runs === 4 ||
          ball.runs === 6
      )
      .slice(-12)
      .map((ball) => ({
        seq: ball.seq,
        innings: ball.innings,
        over: ball.over,
        runs: ball.runs,
        wicket: ball.wicket,
        batter: ball.batter,
        bowler: ball.bowler,
        commentary: ball.commentary,
      }));

    let summary: string;
    let aiGenerated = true;

    try {
      summary = await generateMatchSummary({
        matchName: match.name,
        status: match.status,
        innings,
        keyMoments,
      });
    } catch (aiError) {
      aiGenerated = false;

      console.error(
        "AI summary unavailable; using fallback summary:",
        aiError
      );

      summary = createFallbackSummary(
        match.name,
        match.status,
        innings,
        keyMoments
      );
    }

    return res.status(200).json({
      matchId,
      matchName: match.name,
      status: match.status,
      innings,
      summary,
      aiGenerated,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Match summary error:", error);
    return res.status(500).json({
      error: "Unable to generate match summary",
    });
  }
});

// Ask the Match
const askSchema = z.object({
  question: z.string().trim().min(3).max(500),
});

router.post("/:id/ask", async (req, res) => {
  const matchId = String(req.params.id);
  const parsed = askSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: "Question must contain 3-500 characters",
    });
  }

  try {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      return res.status(404).json({
        error: "Match not found",
      });
    }

    const balls = await prisma.ball.findMany({
      where: { matchId },
      orderBy: { seq: "desc" },
      take: 12,
    });

    const inningsNumbers = [
      ...new Set(balls.map((ball) => ball.innings)),
    ];

    const score = await Promise.all(
      inningsNumbers.map(async (innings) => {
        const inningsBalls = await prisma.ball.findMany({
          where: { matchId, innings },
        });

        const runs = inningsBalls.reduce(
          (total, ball) => total + ball.runs + ball.extras,
          0
        );

        const wickets = inningsBalls.filter(
          (ball) => ball.wicket
        ).length;

        const legalBalls = inningsBalls.filter(
          (ball) => ball.legalDelivery
        ).length;

        return {
          innings,
          runs,
          wickets,
          overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
          runRate:
            legalBalls === 0
              ? 0
              : Number(((runs / legalBalls) * 6).toFixed(2)),
        };
      })
    );

    const answer = await askMatchAI(parsed.data.question, {
      matchName: match.name,
      score,
      recentBalls: balls.reverse().map((ball) => ({
        seq: ball.seq,
        runs: ball.runs,
        extras: ball.extras,
        wicket: ball.wicket,
        commentary: ball.commentary,
      })),
    });

    return res.status(200).json({ answer });
  } catch (error) {
    console.error("Ask the Match failed:", error);
    return res.status(503).json({
      error: "AI match assistant is temporarily unavailable",
    });
  }
});

export default router;
