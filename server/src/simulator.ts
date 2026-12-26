
import { generateBallCommentary } from "./ai.js";
import { broadcastCommentary, broadcastBall } from "./websocket.js";
import { prisma } from "./db.js";

const deliveries = [
  { runs: 1, extras: 0, wicket: false, legalDelivery: true },
  { runs: 0, extras: 0, wicket: false, legalDelivery: true },
  { runs: 4, extras: 0, wicket: false, legalDelivery: true },
  { runs: 0, extras: 0, wicket: false, legalDelivery: true },
  { runs: 2, extras: 0, wicket: false, legalDelivery: true },
  { runs: 0, extras: 0, wicket: false, legalDelivery: true },
  {
    runs: 0,
    extras: 1,
    wicket: false,
    legalDelivery: false,
    extraType: "WIDE",
  },
  { runs: 0, extras: 0, wicket: true, legalDelivery: true },
];

const buckets = ["0-5", "6-10", "11+"] as const;
const deliveryIndexes = new Map<string, number>();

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

  const actualIndex = totalRuns <= 5 ? 0 : totalRuns <= 10 ? 1 : 2;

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
    `Over ${over + 1} completed: ${totalRuns} runs. Predictions scored.`
  );
}

export async function simulateBall(matchId: string): Promise<boolean> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
  });

  if (!match || match.status === "COMPLETED") {
    return false;
  }

  const legalBalls = await prisma.ball.count({
    where: { matchId, innings: 1, legalDelivery: true },
  });

  const currentWickets = await prisma.ball.count({
    where: { matchId, innings: 1, wicket: true },
  });

  if (legalBalls >= 120 || currentWickets >= 10) {
    await prisma.match.update({
      where: { id: matchId },
      data: { status: "COMPLETED" },
    });

    deliveryIndexes.delete(matchId);
    console.log(`Match ${matchId}: innings completed.`);
    return false;
  }

  const lastBall = await prisma.ball.findFirst({
    where: { matchId },
    orderBy: { seq: "desc" },
  });

  const seq = (lastBall?.seq ?? 0) + 1;
  const over = Math.floor(legalBalls / 6);

  const deliveryIndex = deliveryIndexes.get(matchId) ?? 0;
  const selectedDelivery = deliveries[
    deliveryIndex % deliveries.length
  ]!;

  deliveryIndexes.set(matchId, deliveryIndex + 1);

  // Never allow the simulator to generate an 11th wicket.
  const delivery =
    currentWickets >= 9 && selectedDelivery.wicket
      ? { ...selectedDelivery, wicket: false }
      : selectedDelivery;

  const ballInOver = (legalBalls % 6) + 1;

  const ball = await prisma.ball.create({
    data: {
      matchId,
      seq,
      innings: 1,
      over,
      ballInOver,
      ...delivery,
      batter: "Demo Batter",
      bowler: "Demo Bowler",
      commentary: null,
    },
  });

  broadcastBall(matchId, ball);
  console.log(`Match ${matchId}: ball ${seq} saved and broadcast`);

  // Generate commentary without blocking live score delivery.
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

      console.log(`AI commentary generated for ball ${ball.seq}`);
    } catch (error) {
      console.error(`Commentary failed for ball ${ball.seq}:`, error);
    }
  })();

  const nextLegalBalls =
    legalBalls + (delivery.legalDelivery ? 1 : 0);

  const nextWickets =
    currentWickets + (delivery.wicket ? 1 : 0);

  const overCompleted =
    delivery.legalDelivery && nextLegalBalls % 6 === 0;

  const inningsCompleted =
    nextLegalBalls >= 120 || nextWickets >= 10;

  if (overCompleted || inningsCompleted) {
    await scoreCompletedOver(matchId, 1, over);
  }

  if (inningsCompleted) {
    await prisma.match.update({
      where: { id: matchId },
      data: { status: "COMPLETED" },
    });

    deliveryIndexes.delete(matchId);
    console.log(`Match ${matchId}: innings completed.`);
    return false;
  }

  return true;
}
