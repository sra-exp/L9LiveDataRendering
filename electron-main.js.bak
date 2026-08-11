const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { SerialPort } = require("serialport");

const mainLogPath = path.join(process.cwd(), "electron-main.log");
function log(message) {
  const line = `[${new Date().toISOString()}] ${message}`;
  try {
    fs.appendFileSync(mainLogPath, `${line}\n`, "utf8");
  } catch {
  }
  console.log(line);
}

let mainWindow;
let activeGeneration = 0;  // Changes on each start/stop to kill queued handlers
let active = {
  port: null,
  stream: null,
  outPath: "",
  endpoint: "",
  partial: "",
  closingPromise: null,
  generation: 0
};
let serialOpQueue = Promise.resolve();

function runSerialOp(work) {
  // Ensure start/stop cannot race each other.
  const next = serialOpQueue.then(work, work);
  serialOpQueue = next.catch(() => {});
  return next;
}

function normalizePorts(apiPorts, fsPorts) {
  const map = new Map();
  for (const p of [...apiPorts, ...fsPorts]) {
    if (p.path) {
      map.set(p.path, p);
    }
  }
  return [...map.values()];
}

function rankPort(p) {
  const n = `${p.path || ""} ${p.manufacturer || ""} ${p.friendlyName || ""}`.toLowerCase();
  if (n.includes("usbmodem")) return 100;
  if (n.includes("usbserial")) return 90;
  if (n.includes("stmicro")) return 80;
  if (n.includes("silicon")) return 70;
  if (n.includes("ftdi")) return 60;
  if (n.includes("wch")) return 50;
  return 0;
}

async function listPorts() {
  const apiPorts = await SerialPort.list();
  const fsPorts = [];

  try {
    const devNames = fs.readdirSync("/dev");
    for (const n of devNames) {
      if (/^(cu|tty)\.(usbmodem|usbserial|SLAB|wch|serial)/i.test(n)) {
        fsPorts.push({
          path: `/dev/${n}`,
          manufacturer: "device-node",
          friendlyName: n
        });
      }
    }
  } catch {
  }

  return normalizePorts(apiPorts, fsPorts).sort((a, b) => rankPort(b) - rankPort(a));
}

function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1080,
    height: 760,
    title: "Mac Serial Logger",
    webPreferences: {
      preload: path.join(__dirname, "electron-preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.on("closed", () => {
    log("Main window closed");
    mainWindow = null;
  });

  mainWindow.webContents.on("did-fail-load", (_event, code, desc, url) => {
    log(`did-fail-load code=${code} desc=${desc} url=${url}`);
  });

  mainWindow.webContents.on("render-process-gone", (_event, details) => {
    log(`render-process-gone reason=${details.reason} exitCode=${details.exitCode}`);
  });

  mainWindow.webContents.on("unresponsive", () => {
    log("Renderer became unresponsive");
  });

  const htmlPath = path.join(__dirname, "desktop", "index.html");
  try {
    await mainWindow.loadFile(htmlPath);
    log(`Loaded UI: ${htmlPath}`);
  } catch (err) {
    log(`Failed to load UI: ${err?.message || err}`);
    await mainWindow.loadURL("data:text/html,<h2>UI failed to load. Check electron-main.log</h2>");
  }

  mainWindow.show();
  mainWindow.focus();
}

async function pushToEndpoint(endpoint, line) {
  if (!endpoint) return;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        payload: line
      })
    });
    if (!res.ok) {
      send("serial-warning", { message: `Endpoint returned ${res.status}` });
    }
  } catch (err) {
    send("serial-warning", { message: `Endpoint push failed: ${err?.message || "unknown"}` });
  }
}

function maybeWarnHardware(line) {
  const l = line.toLowerCase();
  if (
    l.includes("undervoltage") ||
    l.includes("short circuit") ||
    l.includes("probe stopped") ||
    l.includes("overcurrent")
  ) {
    send("serial-warning", { message: `Hardware warning: ${line}` });
  }
}

async function closeActivePort() {
  const session = active;
  if (!session.port && !session.stream) {
    return;
  }

  // Increment generation IMMEDIATELY to kill all pending data handler callbacks
  activeGeneration++;

  if (session.closingPromise) {
    await session.closingPromise;
    return;
  }

  session.closingPromise = (async () => {
    if (session.port) {
      session.port.removeAllListeners("data");
      session.port.removeAllListeners("error");
      try {
        session.port.pause();
      } catch {
      }

      // Destroy port immediately for hard cutoff
      try {
        session.port.destroy();
      } catch {
      }

      if (session.port.isOpen) {
        try {
          await new Promise((resolve) => {
            session.port.close(() => resolve());
          });
        } catch {
        }
      }
    }

    if (session.stream) {
      try {
        await new Promise((resolve) => {
          session.stream.end(() => resolve());
        });
      } catch {
      }
    }
  })();

  await session.closingPromise;

  if (active === session) {
    active = {
      port: null,
      stream: null,
      outPath: "",
      endpoint: "",
      partial: "",
      closingPromise: null,
      generation: 0
    };
  }
}

ipcMain.handle("serial:list-ports", async () => {
  const ports = await listPorts();
  return { ports };
});

ipcMain.handle("serial:start", async (_event, cfg) => {
  return runSerialOp(async () => {
    await closeActivePort();

    const ports = await listPorts();
    if (!ports.length) {
      throw new Error("No serial ports found");
    }

    const selected = cfg.port
      ? ports.find((p) => p.path === cfg.port)
      : ports[0];

    if (!selected) {
      throw new Error(`Requested port not found: ${cfg.port}`);
    }

    const outPath = path.resolve(process.cwd(), cfg.outPath || "serial-log.txt");
    const appendMode = cfg.append !== false;
    const stream = fs.createWriteStream(outPath, { flags: appendMode ? "a" : "w" });

    const port = new SerialPort({
      path: selected.path,
      baudRate: Number(cfg.baudRate || 921600),
      dataBits: 8,
      stopBits: 1,
      parity: "none",
      autoOpen: false
    });

    await new Promise((resolve, reject) => {
      port.open((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
    });

    await new Promise((resolve) => {
      port.set({ dtr: true, rts: true }, () => resolve());
    });

    const generation = ++activeGeneration;
    const session = {
      port,
      stream,
      outPath,
      endpoint: String(cfg.endpoint || "").trim(),
      partial: "",
      closingPromise: null,
      generation
    };
    active = session;

    port.on("error", (err) => {
      if (active.generation !== generation) return;
      send("serial-status", { text: `Port error: ${err.message}` });
    });

    port.on("data", (buf) => {
      // Check generation at ENTRY before ANY processing
      if (active.generation !== generation) {
        return;
      }

      session.partial += buf.toString("utf8");
      const lines = session.partial.split(/\r?\n/);
      session.partial = lines.pop() || "";

      for (const line of lines) {
        // Re-check generation inside loop to catch stop mid-process
        if (active.generation !== generation) {
          return;
        }
        session.stream.write(`${line}\n`);
        send("serial-data", { line });
        maybeWarnHardware(line);
        void pushToEndpoint(session.endpoint, line);
      }
    });

    send("serial-status", { text: `Connected: ${selected.path} @ ${cfg.baudRate || 921600}` });
    return { selectedPort: selected.path, outPath };
  });
});

ipcMain.handle("serial:stop", async () => {
  return runSerialOp(async () => {
    await closeActivePort();
    send("serial-status", { text: "Disconnected" });
    return { ok: true };
  });
});

app.whenReady().then(async () => {
  log(`App ready on platform=${process.platform}`);
  await createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

process.on("uncaughtException", (err) => {
  log(`uncaughtException: ${err?.stack || err}`);
});

process.on("unhandledRejection", (reason) => {
  log(`unhandledRejection: ${reason}`);
});

app.on("window-all-closed", () => {
  closeActivePort();
  if (process.platform !== "darwin") {
    app.quit();
  }
});
