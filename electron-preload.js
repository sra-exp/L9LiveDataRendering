const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("serialDesktop", {
  listPorts: () => ipcRenderer.invoke("serial:list-ports"),
  start: (cfg) => ipcRenderer.invoke("serial:start", cfg),
  stop: () => ipcRenderer.invoke("serial:stop"),
  onData: (cb) => ipcRenderer.on("serial-data", (_evt, payload) => cb(payload)),
  onStatus: (cb) => ipcRenderer.on("serial-status", (_evt, payload) => cb(payload)),
  onWarning: (cb) => ipcRenderer.on("serial-warning", (_evt, payload) => cb(payload))
});
