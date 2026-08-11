import { registerPlugin } from "https://cdn.jsdelivr.net/npm/@capacitor/core@7.4.2/+esm";

export const SerialBridge = registerPlugin("SerialBridge", {
  web: () => import("./web.js").then((m) => new m.SerialBridgeWeb())
});