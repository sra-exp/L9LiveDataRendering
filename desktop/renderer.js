const portSelect = document.getElementById("portSelect");
const refreshBtn = document.getElementById("refreshBtn");
const baudInput = document.getElementById("baudInput");
const outPathInput = document.getElementById("outPathInput");
const endpointInput = document.getElementById("endpointInput");
const appendInput = document.getElementById("appendInput");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const clearBtn = document.getElementById("clearBtn");
const statusText = document.getElementById("statusText");
const logView = document.getElementById("logView");
const warnPanel = document.getElementById("warnPanel");

let running = false;
let busy = false;

function setBusy(value) {
  busy = value;
  startBtn.disabled = busy || running;
  stopBtn.disabled = busy;
  refreshBtn.disabled = busy || running;
}

function setStatus(text) {
  statusText.textContent = text;
}

function appendLog(line) {
  logView.textContent += `${line}\n`;
  logView.scrollTop = logView.scrollHeight;
}

function showWarn(message) {
  warnPanel.hidden = false;
  warnPanel.textContent = message;
}

async function refreshPorts() {
  const { ports } = await window.serialDesktop.listPorts();

  portSelect.innerHTML = "";
  if (!ports.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "No serial ports found";
    portSelect.appendChild(option);
    setStatus("No serial ports found");
    return;
  }

  for (const p of ports) {
    const option = document.createElement("option");
    option.value = p.path;
    option.textContent = `${p.path} | ${p.manufacturer || "unknown"}`;
    portSelect.appendChild(option);
  }

  setStatus(`Detected ${ports.length} serial port(s)`);
}

async function start() {
  if (running || busy) return;
  setBusy(true);

  const cfg = {
    port: portSelect.value,
    baudRate: Number(baudInput.value || 921600),
    outPath: outPathInput.value.trim() || "serial-log.txt",
    endpoint: endpointInput.value.trim(),
    append: appendInput.checked
  };

  try {
    const res = await window.serialDesktop.start(cfg);
    running = true;
    setStatus(`Reading from ${res.selectedPort} @ ${cfg.baudRate}`);
    appendLog(`[INFO] Logging to ${res.outPath}`);
  } catch (err) {
    setStatus(`Start failed: ${err.message || "unknown"}`);
  } finally {
    setBusy(false);
  }
}

async function stop() {
  if (busy) return;
  running = false;
  setBusy(true);
  try {
    await window.serialDesktop.stop();
    setStatus("Disconnected");
  } catch (err) {
    setStatus(`Stop failed: ${err.message || "unknown"}`);
  } finally {
    setBusy(false);
  }
}

refreshBtn.addEventListener("click", refreshPorts);
startBtn.addEventListener("click", start);
stopBtn.addEventListener("click", stop);
clearBtn.addEventListener("click", () => {
  logView.textContent = "";
  warnPanel.hidden = true;
  warnPanel.textContent = "";
});

window.serialDesktop.onData((payload) => {
  if (!running) return;
  appendLog(payload.line);
});

window.serialDesktop.onStatus((payload) => {
  setStatus(payload.text);
  if (String(payload.text || "").startsWith("Port error:")) {
    running = false;
    setBusy(false);
  }
});

window.serialDesktop.onWarning((payload) => {
  showWarn(payload.message);
});

refreshPorts();
setBusy(false);
