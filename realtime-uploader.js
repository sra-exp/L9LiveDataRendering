class RealtimeUploader {
  constructor(options = {}) {
    this.url = options.url || "";
    this.maxQueueSize = Number(options.maxQueueSize || 2000);
    this.baseBackoffMs = Number(options.baseBackoffMs || 500);
    this.maxBackoffMs = Number(options.maxBackoffMs || 15000);

    this.ws = null;
    this.connected = false;
    this.closedByUser = false;
    this.reconnectAttempt = 0;
    this.reconnectTimer = null;
    this.flushScheduled = false;
    this.queue = [];

    this.WebSocketImpl = null;
    this.openState = 1;
    this.initWebSocketImpl();
  }

  initWebSocketImpl() {
    if (typeof globalThis.WebSocket === "function") {
      this.WebSocketImpl = globalThis.WebSocket;
      this.openState = typeof globalThis.WebSocket.OPEN === "number"
        ? globalThis.WebSocket.OPEN
        : 1;
      return;
    }

    try {
      const wsPkg = require("ws");
      this.WebSocketImpl = wsPkg.WebSocket || wsPkg;
      this.openState = typeof this.WebSocketImpl.OPEN === "number"
        ? this.WebSocketImpl.OPEN
        : 1;
    } catch {
      this.WebSocketImpl = null;
      this.openState = 1;
    }
  }

  onSocket(ws, eventName, handler) {
    if (typeof ws.addEventListener === "function") {
      ws.addEventListener(eventName, handler);
      return;
    }
    if (typeof ws.on === "function") {
      ws.on(eventName, handler);
    }
  }

  setUrl(nextUrl) {
    this.url = String(nextUrl || "").trim();
  }

  connect() {
    if (!this.url) {
      return;
    }

    if (!this.url.startsWith("wss://")) {
      console.warn(`[RealtimeUploader] Refusing non-wss URL: ${this.url}`);
      return;
    }

    if (this.connected || this.ws) {
      return;
    }

    if (!this.WebSocketImpl) {
      console.warn("[RealtimeUploader] WebSocket is unavailable in this runtime.");
      return;
    }

    this.closedByUser = false;
    console.log(`[RealtimeUploader] Connecting: ${this.url}`);

    const ws = new this.WebSocketImpl(this.url);
    this.ws = ws;

    this.onSocket(ws, "open", () => {
      if (this.ws !== ws) return;
      this.connected = true;
      this.reconnectAttempt = 0;
      console.log("[RealtimeUploader] Connected");
      this.scheduleFlush();
    });

    this.onSocket(ws, "close", (eventOrCode, maybeReason) => {
      if (this.ws !== ws) return;
      this.connected = false;
      this.ws = null;

      let code = 1000;
      let reason = "";
      if (typeof eventOrCode === "object" && eventOrCode !== null) {
        code = Number(eventOrCode.code || 1000);
        reason = String(eventOrCode.reason || "");
      } else {
        code = Number(eventOrCode || 1000);
        reason = String(maybeReason || "");
      }

      console.log(`[RealtimeUploader] Disconnected code=${code} reason=${reason}`);
      if (!this.closedByUser) {
        this.scheduleReconnect();
      }
    });

    this.onSocket(ws, "error", (event) => {
      if (this.ws !== ws) return;
      const msg = event?.message || event?.error?.message || "";
      console.log("[RealtimeUploader] Socket error", msg);
    });
  }

  disconnect() {
    const hadActiveSocket = Boolean(this.ws || this.reconnectTimer || this.connected);
    this.closedByUser = true;
    this.clearReconnectTimer();
    this.connected = false;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
      }
      this.ws = null;
    }
    if (hadActiveSocket) {
      console.log("[RealtimeUploader] Disconnected by app");
    }
  }

  enqueueLine(line) {
    const payload = {
      timestamp: new Date().toISOString(),
      data: line
    };

    if (this.queue.length >= this.maxQueueSize) {
      this.queue.shift();
    }
    this.queue.push(payload);

    if (this.connected) {
      this.scheduleFlush();
    } else {
      this.connect();
    }
  }

  scheduleReconnect() {
    if (this.reconnectTimer || this.closedByUser) {
      return;
    }

    const delay = Math.min(
      this.maxBackoffMs,
      this.baseBackoffMs * Math.pow(2, this.reconnectAttempt)
    );
    this.reconnectAttempt += 1;

    console.log(`[RealtimeUploader] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempt})`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  scheduleFlush() {
    if (this.flushScheduled) {
      return;
    }
    this.flushScheduled = true;
    setImmediate(() => {
      this.flushScheduled = false;
      this.flushQueue();
    });
  }

  flushQueue() {
    if (!this.connected || !this.ws || this.ws.readyState !== this.openState) {
      return;
    }

    // Small chunk keeps serial processing responsive under heavy throughput.
    const chunkSize = 100;
    for (let i = 0; i < chunkSize && this.queue.length > 0; i += 1) {
      const payload = this.queue[0];
      try {
        this.ws.send(JSON.stringify(payload));
        this.queue.shift();
      } catch {
        break;
      }
    }

    if (this.queue.length > 0 && this.connected) {
      this.scheduleFlush();
    }
  }
}

module.exports = { RealtimeUploader };
