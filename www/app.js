import { Capacitor } from "https://cdn.jsdelivr.net/npm/@capacitor/core@7.4.2/+esm";
import { Filesystem, Directory } from "https://cdn.jsdelivr.net/npm/@capacitor/filesystem@7.1.4/+esm";
import { SerialBridge } from "./serial-bridge.js";

const statusText = document.getElementById("statusText");
const streamView = document.getElementById("streamView");
const diagnosticsPanel = document.getElementById("diagnosticsPanel");

const connectBtn = document.getElementById("connectBtn");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const disconnectBtn = document.getElementById("disconnectBtn");
const downloadBtn = document.getElementById("downloadBtn");
const clearBtn = document.getElementById("clearBtn");
const refreshPortsBtn = document.getElementById("refreshPortsBtn");

const baudRateInput = document.getElementById("baudRate");
const dataBitsInput = document.getElementById("dataBits");
const stopBitsInput = document.getElementById("stopBits");
const parityInput = document.getElementById("parity");
const fileNameInput = document.getElementById("fileName");
const endpointUrlInput = document.getElementById("endpointUrl");
const pushEnabledInput = document.getElementById("pushEnabled");
const portNameInput = document.getElementById("portName");
const portSelect = document.getElementById("portSelect");

let isReading = false;
let listenerRef = null;
let logBuffer = "";

function updateStatus(message) {
  statusText.textContent = message;
}

function appendLine(line) {
  logBuffer += `${line}\n`;
  streamView.textContent += `${line}\n`;
  streamView.scrollTop = streamView.scrollHeight;
}

function updateDiagnostics(line) {
  const lower = String(line || "").toLowerCase();
  const isWarning =
    lower.includes("undervoltage") ||
    lower.includes("short circuit") ||
    lower.includes("probe stopped") ||
    lower.includes("overcurrent") ||
    lower.includes("error:");

  if (isWarning) {
    diagnosticsPanel.classList.add("warn");
    diagnosticsPanel.textContent = `Hardware warning detected: ${line}`;
  }
}

async function refreshPorts() {
  portSelect.innerHTML = "";
  const fallback = document.createElement("option");
  fallback.value = "";
  fallback.textContent = "Auto-select / first available";
  portSelect.appendChild(fallback);

  try {
    const result = await SerialBridge.listPorts();
    const ports = Array.isArray(result?.ports) ? result.ports : [];

    for (const p of ports) {
      const option = document.createElement("option");
      option.value = p.path || p.name || "";
      option.textContent = p.label || p.path || p.name || "Unknown port";
      portSelect.appendChild(option);
    }

    if (ports.length > 0) {
      const preferred = ports.find((p) =>
        /usbmodem|usbserial|SLAB|wch|stm/i.test(`${p.path || ""} ${p.label || ""}`)
      );
      const selected = preferred || ports[0];
      const value = selected.path || selected.name || "";
      portSelect.value = value;
      portNameInput.value = value;
      updateStatus(`Detected ${ports.length} port(s)`);
    }
  } catch {
    updateStatus("Port discovery not available on this platform. Use manual Serial Port field.");
  }
}

async function appendToTxt(line) {
  const fileName = fileNameInput.value.trim() || "serial-log.txt";

  if (Capacitor.getPlatform() === "web") {
    return;
  }

  try {
    await Filesystem.appendFile({
      path: fileName,
      data: `${line}\n`,
      directory: Directory.Documents,
      encoding: "utf8"
    });
  } catch {
    await Filesystem.writeFile({
      path: fileName,
      data: `${line}\n`,
      directory: Directory.Documents,
      encoding: "utf8"
    });
  }
}

async function pushToEndpoint(line) {
  const isEnabled = pushEnabledInput.checked;
  const endpoint = endpointUrlInput.value.trim();

  if (!isEnabled || !endpoint) {
    return;
  }

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timestamp: new Date().toISOString(),
        payload: line
      })
    });

    if (!response.ok) {
      appendLine(`[WARN] Endpoint returned ${response.status}`);
    }
  } catch (error) {
    appendLine(`[WARN] Endpoint push failed: ${error?.message || "unknown error"}`);
  }
}

function getSerialConfig() {
  return {
    portName: portNameInput.value.trim(),
    baudRate: Number(baudRateInput.value),
    dataBits: Number(dataBitsInput.value),
    stopBits: Number(stopBitsInput.value),
    parity: parityInput.value
  };
}

async function connect() {
  try {
    if (!portNameInput.value.trim() && portSelect.value) {
      portNameInput.value = portSelect.value;
    }
    const cfg = getSerialConfig();
    await SerialBridge.connect(cfg);
    updateStatus("Connected");
  } catch (error) {
    updateStatus(`Connect failed: ${error?.message || "unknown"}`);
  }
}

async function disconnect() {
  try {
    await SerialBridge.disconnect();
    updateStatus("Disconnected");
  } catch (error) {
    updateStatus(`Disconnect failed: ${error?.message || "unknown"}`);
  }
}

async function startReading() {
  if (isReading) {
    return;
  }

  try {
    isReading = true;
    updateStatus("Reading...");

    listenerRef = await SerialBridge.addListener("serialData", async (event) => {
      const line = typeof event?.line === "string" ? event.line : JSON.stringify(event);
      appendLine(line);
      updateDiagnostics(line);
      await appendToTxt(line);
      await pushToEndpoint(line);
    });

    await SerialBridge.startReading();
  } catch (error) {
    isReading = false;
    updateStatus(`Start read failed: ${error?.message || "unknown"}`);
  }
}

async function stopReading() {
  if (!isReading) {
    return;
  }

  try {
    await SerialBridge.stopReading();
    if (listenerRef) {
      listenerRef.remove();
      listenerRef = null;
    }
    isReading = false;
    updateStatus("Reading stopped");
  } catch (error) {
    updateStatus(`Stop read failed: ${error?.message || "unknown"}`);
  }
}

function downloadTxt() {
  const fileName = fileNameInput.value.trim() || "serial-log.txt";
  const blob = new Blob([logBuffer], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

connectBtn.addEventListener("click", connect);
startBtn.addEventListener("click", startReading);
stopBtn.addEventListener("click", stopReading);
disconnectBtn.addEventListener("click", disconnect);
clearBtn.addEventListener("click", () => {
  streamView.textContent = "";
  logBuffer = "";
  diagnosticsPanel.classList.remove("warn");
  diagnosticsPanel.textContent = "No diagnostics yet.";
});
downloadBtn.addEventListener("click", downloadTxt);
refreshPortsBtn.addEventListener("click", refreshPorts);
portSelect.addEventListener("change", () => {
  portNameInput.value = portSelect.value;
});

updateStatus("Ready");
refreshPorts();