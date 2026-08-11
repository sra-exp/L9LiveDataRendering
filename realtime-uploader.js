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

    if (typeof WebSocket === "undefined") {
      console.warn("[RealtimeUploader] WebSocket is unavailable in this runtime.");
      return;
    }

    this.closedByUser = false;
    console.log(`[RealtimeUploader] Connecting: ${this.url}`);

    const ws = new WebSocket(this.url);
    this.ws = ws;

    ws.addEventListener("open", () => {
      if (this.ws !== ws) return;
      this.connected = true;
      this.reconnectAttempt = 0;
      console.log("[RealtimeUploader] Connected");
      this.scheduleFlush();
    });

    ws.addEventListener("close", (event) => {
      if (this.ws !== ws) return;
      this.connected = false;
      this.ws = null;
      console.log(`[RealtimeUploader] Disconnected code=${event.code} reason=${event.reason || ""}`);
      if (!this.closedByUser) {
        this.scheduleReconnect();
      }
    });

    ws.addEventListener("error", (event) => {
      if (this.ws !== ws) return;
      console.log("[RealtimeUploader] Socket error", event?.message || "");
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
    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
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
