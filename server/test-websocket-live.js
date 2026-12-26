import WebSocket from "ws";

const socket = new WebSocket("ws://localhost:3000/ws?matchId=demo-v5&since=0");

const received = [];
let finished = false;

const timeout = setTimeout(() => {
  if (finished) return;
  finished = true;
  console.log("FAIL: Timed out. Received:", received);
  socket.close();
  process.exitCode = 1;
}, 40000);

socket.on("open", () => {
  console.log("Connected. Checking replay and live events...");
});

socket.on("message", (data) => {
  const event = JSON.parse(data.toString());

  if (event.type !== "ball") return;

  received.push(event.seq);
  console.log("Received ball sequence:", event.seq);

  if (received.length === 8) {
    finished = true;
    clearTimeout(timeout);

    const correctOrder = received.every((seq, index) => seq === index + 1);

    if (correctOrder) {
      console.log("PASS: Replay-to-live transition works.");
    } else {
      console.log("FAIL: Missing, duplicate, or out-of-order events.");
      console.log("Received:", received);
      process.exitCode = 1;
    }

    socket.close();
  }
});

socket.on("error", (error) => {
  console.error("WebSocket error:", error.message);
});

socket.on("close", () => {
  clearTimeout(timeout);
});
