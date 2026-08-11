#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");
const process = require("node:process");
const { SerialPort } = require("serialport");

function parseArgs(argv) {
  const args = {
    list: false,
    port: "",
    baud: 921600,
    out: "serial-log.txt",
    endpoint: "",
    noAppend: false,
    waitSeconds: 30
  };

  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];

    if (token === "--list") {
      args.list = true;
      continue;
    }

    if (token === "--no-append") {
      args.noAppend = true;
      continue;
    }

    if (token.startsWith("--port=")) {
      args.port = token.split("=")[1] || "";
      continue;
    }

    if (token === "--port") {
      args.port = argv[i + 1] || "";
      i += 1;
      continue;
    }

    if (token.startsWith("--baud=")) {
      const v = Number(token.split("=")[1]);
      if (!Number.isNaN(v) && v > 0) {
        args.baud = v;
      }
      continue;
    }

    if (token === "--baud") {
      const v = Number(argv[i + 1]);
      if (!Number.isNaN(v) && v > 0) {
        args.baud = v;
      }
      i += 1;
      continue;
    }

    if (token.startsWith("--out=")) {
      args.out = token.split("=")[1] || args.out;
      continue;
    }

    if (token === "--out") {
      args.out = argv[i + 1] || args.out;
      i += 1;
      continue;
    }

    if (token.startsWith("--endpoint=")) {
      args.endpoint = token.split("=")[1] || "";
      continue;
    }

    if (token === "--endpoint") {
      args.endpoint = argv[i + 1] || "";
      i += 1;
      continue;
    }

    if (token.startsWith("--wait-seconds=")) {
      const v = Number(token.split("=")[1]);
      if (!Number.isNaN(v) && v >= 0) {
        args.waitSeconds = v;
      }
      continue;
    }

    if (token === "--wait-seconds") {
      const v = Number(argv[i + 1]);
      if (!Number.isNaN(v) && v >= 0) {
        args.waitSeconds = v;
      }
      i += 1;
      continue;
    }
  }

  return args;
}

function rankPort(p) {
  const n = `${p.path || ""} ${p.friendlyName || ""} ${p.manufacturer || ""}`.toLowerCase();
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

  const byPath = new Map();
  for (const p of [...apiPorts, ...fsPorts]) {
    byPath.set(p.path, p);
  }
  const ports = [...byPath.values()];

  if (!ports.length) {
    console.log("No serial ports detected.");
    return ports;
  }

  console.log("Detected serial ports:");
  for (const p of ports) {
    console.log(`- ${p.path} | ${p.manufacturer || "unknown"} | ${p.friendlyName || ""}`);
  }
  return ports;
}

async function listPortsWithWait(waitSeconds) {
  const start = Date.now();
  let ports = await listPorts();

  while (!ports.length && (Date.now() - start) / 1000 < waitSeconds) {
    console.log("Waiting for serial port... reconnect board if needed");
    await new Promise((r) => setTimeout(r, 2000));
    ports = await listPorts();
  }

  return ports;
}

function choosePort(ports, requested) {
  if (requested) {
    const exact = ports.find((p) => p.path === requested);
    if (!exact) {
      throw new Error(`Requested port not found: ${requested}`);
    }
    return exact;
  }

  const sorted = [...ports].sort((a, b) => rankPort(b) - rankPort(a));
  if (!sorted.length) {
    throw new Error("No serial ports available");
  }
  return sorted[0];
}

function warnIfHardwareFault(line) {
  const l = line.toLowerCase();
  const hit =
    l.includes("undervoltage") ||
    l.includes("short circuit") ||
    l.includes("probe stopped") ||
    l.includes("overcurrent");

  if (hit) {
    console.error(`\n[HARDWARE WARNING] ${line}\n`);
  }
}

async function pushToEndpoint(endpoint, line) {
  if (!endpoint) {
    return;
  }

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        payload: line
      })
    });

    if (!res.ok) {
      console.error(`[WARN] Endpoint returned ${res.status}`);
    }
  } catch (err) {
    console.error(`[WARN] Endpoint push failed: ${err?.message || "unknown"}`);
  }
}

async function main() {
  const args = parseArgs(process.argv);
  const ports = await listPortsWithWait(args.waitSeconds);

  if (args.list) {
    return;
  }

  const selected = choosePort(ports, args.port);
  const outPath = path.resolve(process.cwd(), args.out);

  if (!args.noAppend) {
    fs.appendFileSync(outPath, "", "utf8");
  } else {
    fs.writeFileSync(outPath, "", "utf8");
  }

  console.log(`\nConnecting to ${selected.path} @ ${args.baud}`);
  console.log(`Writing logs to ${outPath}`);
  if (args.endpoint) {
    console.log(`Endpoint push enabled: ${args.endpoint}`);
  }

  const port = new SerialPort({
    path: selected.path,
    baudRate: args.baud,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
    autoOpen: false
  });

  let partial = "";

  port.on("error", (err) => {
    console.error(`[PORT ERROR] ${err.message}`);
  });

  port.on("data", async (buf) => {
    partial += buf.toString("utf8");
    const parts = partial.split(/\r?\n/);
    partial = parts.pop() || "";

    for (const line of parts) {
      console.log(line);
      fs.appendFileSync(outPath, `${line}\n`, "utf8");
      warnIfHardwareFault(line);
      await pushToEndpoint(args.endpoint, line);
    }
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

  // Many boards start streaming only after DTR/RTS are asserted.
  await new Promise((resolve) => {
    port.set({ dtr: true, rts: true }, () => resolve());
  });

  console.log("Serial reader started. Press Ctrl+C to stop.\n");

  const close = () => {
    console.log("\nStopping serial reader...");
    port.close(() => process.exit(0));
  };

  process.on("SIGINT", close);
  process.on("SIGTERM", close);
}

main().catch((err) => {
  console.error(`[FATAL] ${err?.message || err}`);
  process.exit(1);
});
