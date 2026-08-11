console.log("Starting test...");
console.log("Process version:", process.version);
console.log("Electron path check:", require.resolve.paths("electron"));

let ipcMain;
try {
  const electron = require("electron");
  console.log("Electron loaded successfully");
  console.log("Electron exports keys:", Object.keys(electron).sort());
  ipcMain = electron.ipcMain;
  console.log("ipcMain type:", typeof ipcMain);
} catch (e) {
  console.error("Failed to load electron:", e.message);
}

if (ipcMain) {
  console.log("SUCCESS: ipcMain is available");
  console.log("ipcMain.handle type:", typeof ipcMain.handle);
} else {
  console.log("FAIL: ipcMain is not available");
}
