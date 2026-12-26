import { Server as SocketIOServer } from "socket.io";
import { WebSocketServer, WebSocket } from "ws";
import { Ball } from "./models.js";

let io;
let wss;

export function initSocket(server) {
  const origins = (process.env.CLIENT_ORIGIN || "http://localhost:5173").split(",");
  // Keep Socket.IO for backwards compatibility with older clients.
  io = new SocketIOServer(server, {
    cors: { origin: origins, methods: ["GET", "POST"] }
  });
  io.on("connection", async socket => {
    const matchId = String(socket.handshake.query.matchId || "demo");
    const since = Math.max(0, Number(socket.handshake.query.since) || 0);
    const room = `match:${matchId}`;
    await socket.join(room);
    let replaying = true;
    const buffer = [];
    const listener = ball => {
      if (ball.matchId !== matchId) return;
      if (replaying) buffer.push(ball);
      else socket.emit("ball", { type: "ball", ...ball });
    };
    socket._ballListener = listener;
    const catchup = await Ball.find({ matchId, seq: { $gt: since } }).sort({ seq: 1 }).lean();
    for (const ball of catchup) socket.emit("ball", { type: "ball", ...ball });
    replaying = false;
    const lastSent = catchup.at(-1)?.seq || since;
    buffer.sort((a, b) => a.seq - b.seq);
    for (const ball of buffer) {
      if (ball.seq > lastSent) socket.emit("ball", { type: "ball", ...ball });
    }
  });

  // Required native WebSocket endpoint: /ws?matchId=demo&since=0
  wss = new WebSocketServer({ noServer: true });
  server.on("upgrade", (request, socket, head) => {
    let url;
    try { url = new URL(request.url, "http://localhost"); }
    catch { socket.destroy(); return; }
    if (url.pathname !== "/ws") return; // allow Socket.IO's own upgrade handler
    wss.handleUpgrade(request, socket, head, ws => wss.emit("connection", ws, request, url));
  });
  wss.on("connection", async (ws, request, url) => {
    const matchId = url.searchParams.get("matchId") || "demo";
    const since = Math.max(0, Number(url.searchParams.get("since")) || 0);
    let replaying = true;
    const buffer = [];
    const listener = ball => {
      if (ball.matchId !== matchId) return;
      if (replaying) buffer.push(ball);
      else sendBall(ws, ball);
    };
    ws._ballListener = listener;
    try {
      const replay = await Ball.find({ matchId, seq: { $gt: since } }).sort({ seq: 1 }).lean();
      for (const ball of replay) sendBall(ws, ball);
      const lastSent = replay.at(-1)?.seq || since;
      replaying = false;
      buffer.sort((a, b) => a.seq - b.seq);
      for (const ball of buffer) if (ball.seq > lastSent) sendBall(ws, ball);
    } catch {
      if (ws.readyState === WebSocket.OPEN) ws.close(1011, "Replay failed");
      return;
    }
    ws.on("close", () => {});
  });
  return io;
}

function sendBall(ws, ball) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: "ball", seq: ball.seq, ...ball }));
  }
}

export function broadcastBall(ball) {
  if (!io) return;
  io.to(`match:${ball.matchId}`).emit("ball", { type: "ball", ...ball });
  if (wss) {
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN && client._ballListener) client._ballListener(ball);
    }
  }
}

export function broadcastChat(matchId, message) {
  io?.to(`match:${matchId}`).emit("chat", message);
}
