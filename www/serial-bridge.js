import { registerPlugin, WebPlugin } from "https://cdn.jsdelivr.net/npm/@capacitor/core@7.4.2/+esm";

class SerialBridgeWeb extends WebPlugin {
  constructor() {
    super();
    this.port = null;
    this.reader = null;
    this.keepReading = false;
    this.textDecoder = new TextDecoder();
    this.partial = "";
  }

  async listPorts() {
    if (!navigator.serial) {
      return { ports: [] };
    }

    const knownPorts = await navigator.serial.getPorts();
    return {
      ports: knownPorts.map((_, i) => ({
        name: `web-port-${i + 1}`,
        path: `web-port-${i + 1}`,
        label: `Web Serial Port ${i + 1}`
      }))
    };
  }

  async connect(config) {
    if (!navigator.serial) {
      throw new Error("Web Serial API is not available. Use Chrome/Edge on macOS.");
    }

    const knownPorts = await navigator.serial.getPorts();
    const requested = String(config?.portName || "").trim();
    if (requested && requested.startsWith("web-port-")) {
      const idx = Number(requested.replace("web-port-", "")) - 1;
      this.port = knownPorts[idx] || null;
    }

    this.port = this.port || knownPorts[0] || (await navigator.serial.requestPort());

    await this.port.open({
      baudRate: Number(config.baudRate),
      dataBits: Number(config.dataBits || 8),
      stopBits: Number(config.stopBits || 1),
      parity: config.parity || "none"
    });

    if (typeof this.port.setSignals === "function") {
      try {
        await this.port.setSignals({ dataTerminalReady: true, requestToSend: true });
      } catch {
      }
    }
  }

  async disconnect() {
    await this.stopReading();
    if (this.port) {
      await this.port.close();
      this.port = null;
    }
  }

  async startReading() {
    if (!this.port || !this.port.readable) {
      throw new Error("Port is not connected");
    }

    this.keepReading = true;

    while (this.port && this.port.readable && this.keepReading) {
      this.reader = this.port.readable.getReader();
      try {
        while (this.keepReading) {
          const { value, done } = await this.reader.read();
          if (done) {
            break;
          }

          if (value) {
            const chunk = this.textDecoder.decode(value, { stream: true });
            this.partial += chunk;
            const lines = this.partial.split(/\r?\n/);
            this.partial = lines.pop() || "";

            for (const line of lines) {
              this.notifyListeners("serialData", { line });
            }
          }
        }
      } finally {
        this.reader.releaseLock();
        this.reader = null;
      }
    }
  }

  async stopReading() {
    this.keepReading = false;
    if (this.reader) {
      try {
        await this.reader.cancel();
      } catch {
      }
    }
  }
}

export const SerialBridge = registerPlugin("SerialBridge", {
  web: () => Promise.resolve(new SerialBridgeWeb())
});
