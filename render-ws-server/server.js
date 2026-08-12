const http = require("node:http");
const { URL } = require("node:url");
const { WebSocketServer, WebSocket } = require("ws");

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
const clients = new Set();

function removeClient(socket) {
  if (clients.has(socket)) {
    clients.delete(socket);
  }
}

function toBufferMessage(raw, isBinary) {
  if (Buffer.isBuffer(raw)) {
    return raw;
  }

  if (raw instanceof ArrayBuffer) {
    return Buffer.from(raw);
  }

  if (ArrayBuffer.isView(raw)) {
    return Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength);
  }

  if (typeof raw === "string") {
    return Buffer.from(raw, "utf8");
  }

  return Buffer.from(String(raw), isBinary ? "binary" : "utf8");
}

wss.on("connection", (socket, req) => {
  const remote = req.socket?.remoteAddress || "unknown";
  clients.add(socket);
  // console.log(`[ws] connected from ${remote}`);
  // console.log(`[ws] clients connected=${clients.size}`);

  socket.on("message", (raw, isBinary) => {
    const messageBuffer = toBufferMessage(raw, isBinary);
    const text = messageBuffer.toString("utf8");

    try {
      const payload = JSON.parse(text);
      const timestamp = String(payload.timestamp || "");
      const data = String(payload.data || "");
      console.log(`${data}`);
    } catch {
      // console.log(`[serial-raw] ${text}`);
    }

    let delivered = 0;
    for (const client of clients) {
      if (client === socket) {
        continue;
      }

      if (client.readyState !== WebSocket.OPEN) {
        continue;
      }

      try {
        client.send(messageBuffer, { binary: Boolean(isBinary) });
        delivered += 1;
      } catch (err) {
        // console.log(`[ws] broadcast send error: ${err?.message || err}`);
        removeClient(client);
        try {
          client.terminate();
        } catch {
        }
      }
    }

    // console.log(`[ws] broadcast delivered=${delivered}`);
  });

  socket.on("close", (code, reason) => {
    removeClient(socket);
    console.log(`[ws] disconnected code=${code} reason=${reason?.toString() || ""}`);
    console.log(`[ws] clients connected=${clients.size}`);
  });

  socket.on("error", (err) => {
    // console.log(`[ws] socket error: ${err.message}`);
    removeClient(socket);
    try {
      socket.terminate();
    } catch {
    }
    // console.log(`[ws] clients connected=${clients.size}`);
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
  // console.log(`[boot] listening on port ${PORT}`);
  // console.log("[boot] websocket endpoint path: /ws");
});
