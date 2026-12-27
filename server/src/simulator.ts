
import { generateBallCommentary } from "./ai.js";
import {
  broadcastCommentary,
  broadcastBall,
} from "./websocket.js";
import { prisma } from "./db.js";

const MAX_OVERS = 20;
const MAX_WICKETS = 10;

const buckets = ["0-5", "6-10", "11+"] as const;

type Delivery = {
  runs: number;
  extras: number;
  wicket: boolean;
  legalDelivery: boolean;
  extraType: string | null;
};

function weightedChoice<T>(
  choices: Array<{ value: T; weight: number }>
): T {
  const totalWeight = choices.reduce(
    (sum, choice) => sum + choice.weight,
    0
  );

  let random = Math.random() * totalWeight;

  for (const choice of choices) {
    random -= choice.weight;
    if (random < 0) return choice.value;
  }

  return choices[choices.length - 1]!.value;
}

function generateDelivery(): Delivery {
  const isWide = Math.random() < 0.035;
  const isNoBall = !isWide && Math.random() < 0.025;

  if (isWide) {
    return {
      runs: 0,
      extras: weightedChoice([
        { value: 1, weight: 85 },
        { value: 2, weight: 12 },
        { value: 3, weight: 3 },
      ]),
      wicket: false,
      legalDelivery: false,
      extraType: "WIDE",
    };
  }

  if (isNoBall) {
    return {
      runs: weightedChoice([
        { value: 0, weight: 45 },
        { value: 1, weight: 25 },
        { value: 2, weight: 8 },
        { value: 4, weight: 16 },
        { value: 6, weight: 6 },
      ]),
      extras: 1,
      wicket: false,
      legalDelivery: false,
      extraType: "NO_BALL",
    };
  }

  if (Math.random() < 0.055) {
    return {
      runs: 0,
      extras: 0,
      wicket: true,
      legalDelivery: true,
      extraType: null,
    };
  }

  return {
    runs: weightedChoice([
      { value: 0, weight: 32 },
      { value: 1, weight: 30 },
      { value: 2, weight: 10 },
      { value: 3, weight: 2 },
      { value: 4, weight: 17 },
      { value: 6, weight: 9 },
    ]),
    extras: 0,
    wicket: false,
    legalDelivery: true,
    extraType: null,
  };
}

async function scoreCompletedOver(
  matchId: string,
  innings: number,
  over: number
) {
  const overBalls = await prisma.ball.findMany({
    where: { matchId, innings, over },
  });

  const totalRuns = overBalls.reduce(
    (total, ball) => total + ball.runs + ball.extras,
    0
  );

  const actualIndex =
    totalRuns <= 5 ? 0 :
    totalRuns <= 10 ? 1 : 2;

  const predictions = await prisma.prediction.findMany({
    where: { matchId, innings, over },
  });

  for (const prediction of predictions) {
    const predictedIndex = buckets.indexOf(
      prediction.bucket as (typeof buckets)[number]
    );

    const points =
      predictedIndex === actualIndex
        ? 10
        : Math.abs(predictedIndex - actualIndex) === 1
          ? 3
          : 0;

    await prisma.prediction.update({
      where: { id: prediction.id },
      data: { points },
    });
  }

  console.log(
    `Innings ${innings}, over ${over + 1}: ${totalRuns} runs. Predictions scored.`
  );
}

export async function simulateBall(
  matchId: string
): Promise<boolean> {
  try {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match || match.status === "COMPLETED") {
      return false;
    }

    const innings = 1;

    const legalBalls = await prisma.ball.count({
      where: { matchId, innings, legalDelivery: true },
    });

    const currentWickets = await prisma.ball.count({
      where: { matchId, innings, wicket: true },
    });

    if (
      legalBalls >= MAX_OVERS * 6 ||
      currentWickets >= MAX_WICKETS
    ) {
      await prisma.match.update({
        where: { id: matchId },
        data: { status: "COMPLETED" },
      });

      console.log(`Match ${matchId}: innings completed.`);
      return false;
    }

    const lastBall = await prisma.ball.findFirst({
      where: { matchId },
      orderBy: { seq: "desc" },
    });

    const seq = (lastBall?.seq ?? 0) + 1;

    const over = Math.floor(legalBalls / 6);
    const ballInOver = (legalBalls % 6) + 1;

    // Do not suppress the 10th wicket.
    const delivery = generateDelivery();

    const ball = await prisma.ball.create({
      data: {
        matchId,
        seq,
        innings,
        over,
        ballInOver,
        ...delivery,
        batter: "Demo Batter",
        bowler: "Demo Bowler",
        commentary: null,
      },
    });

    broadcastBall(matchId, ball);

    console.log(
      `Match ${matchId}: ${over + 1}.${ballInOver} saved, sequence ${seq}`
    );

    void (async () => {
      try {
        const commentary = await generateBallCommentary(ball);

        await prisma.ball.update({
          where: { id: ball.id },
          data: { commentary },
        });

        broadcastCommentary(matchId, {
          seq: ball.seq,
          commentary,
        });

        console.log(`AI commentary generated for sequence ${seq}`);
      } catch (error) {
        console.error(
          `Commentary failed for sequence ${seq}:`,
          error
        );
      }
    })();

    const nextLegalBalls =
      legalBalls + (delivery.legalDelivery ? 1 : 0);

    const nextWickets =
      currentWickets + (delivery.wicket ? 1 : 0);

    const overCompleted =
      delivery.legalDelivery && nextLegalBalls % 6 === 0;

    const inningsCompleted =
      nextLegalBalls >= MAX_OVERS * 6 ||
      nextWickets >= MAX_WICKETS;

    if (overCompleted || inningsCompleted) {
      await scoreCompletedOver(matchId, innings, over);
    }

    if (inningsCompleted) {
      await prisma.match.update({
        where: { id: matchId },
        data: { status: "COMPLETED" },
      });

      console.log(`Match ${matchId}: innings completed.`);
      return false;
    }

    return true;
  } catch (error) {
    console.error("Simulator error:", error);
    throw error;
  }
}
