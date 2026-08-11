try {
  const { app, BrowserWindow, ipcMain } = require("electron");
  console.log("Require succeeded");
  console.log("ipcMain type:", typeof ipcMain);
  console.log("ipcMain value:", ipcMain);
} catch (e) {
  console.error("Require failed:", e.message);
}
