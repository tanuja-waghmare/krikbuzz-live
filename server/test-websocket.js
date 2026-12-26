
import WebSocket from "ws";

const matchId = "demo-v4";
const since = 130;

const socket = new WebSocket(
  `ws://localhost:3000/ws?matchId=${matchId}&since=${since}`
);

const receivedSequences = [];
let completed = false;

socket.on("open", () => {
  console.log("WebSocket connected.");
  console.log(`Requesting replay after sequence ${since}`);
});

socket.on("message", (data) => {
  const event = JSON.parse(data.toString());

  if (event.type !== "ball") return;

  receivedSequences.push(event.seq);

  console.log("Received sequence:", event.seq);

  if (receivedSequences.length === 7) {
    completed = true;

    const expected = [131, 132, 133, 134, 135, 136, 137];

    const correctOrder =
      JSON.stringify(receivedSequences) === JSON.stringify(expected);

    const noDuplicates =
      new Set(receivedSequences).size === receivedSequences.length;

    console.log("\n--- WebSocket Replay Results ---");
    console.log("Expected:", expected);
    console.log("Received:", receivedSequences);
    console.log("Correct order:", correctOrder);
    console.log("No duplicates:", noDuplicates);

    if (correctOrder && noDuplicates) {
      console.log("PASS: Replay test successful.");
    } else {
      console.log("FAIL: Replay test unsuccessful.");
    }

    socket.close();
  }
});

socket.on("error", (error) => {
  console.error("WebSocket error:", error.message);
});

const timeout = setTimeout(() => {
  if (!completed) {
    console.log("FAIL: Test timed out.");
    console.log("Received:", receivedSequences);
    socket.close();
  }
}, 10000);

socket.on("close", () => {
  clearTimeout(timeout);
});
