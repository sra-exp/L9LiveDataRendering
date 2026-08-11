const http = require("node:http");
const { URL } = require("node:url");
const { WebSocketServer } = require("ws");

const PORT = Number(process.env.PORT || 10000);

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("WebSocket server is running. Connect to /ws");
});

const wss = new WebSocketServer({ noServer: true });

wss.on("connection", (socket, req) => {
  const remote = req.socket?.remoteAddress || "unknown";
  console.log(`[ws] connected from ${remote}`);

  socket.on("message", (raw) => {
    const text = raw.toString("utf8");
    try {
      const payload = JSON.parse(text);
      const timestamp = String(payload.timestamp || "");
      const data = String(payload.data || "");
      console.log(`[serial] ${timestamp} ${data}`);
    } catch {
      console.log(`[serial-raw] ${text}`);
    }
  });

  socket.on("close", (code, reason) => {
    console.log(`[ws] disconnected code=${code} reason=${reason?.toString() || ""}`);
  });

  socket.on("error", (err) => {
    console.log(`[ws] socket error: ${err.message}`);
  });
});

server.on("upgrade", (req, socket, head) => {
  let pathname = "/";
  try {
    pathname = new URL(req.url, `http://${req.headers.host}`).pathname;
  } catch {
    socket.destroy();
    return;
  }

  if (pathname !== "/ws") {
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (client) => {
    wss.emit("connection", client, req);
  });
});

server.listen(PORT, () => {
  console.log(`[boot] listening on port ${PORT}`);
  console.log("[boot] websocket endpoint path: /ws");
});
