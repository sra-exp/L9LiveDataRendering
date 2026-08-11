export interface SerialConfig {
  portName?: string;
  baudRate: number;
  dataBits?: number;
  stopBits?: number;
  parity?: 'none' | 'even' | 'odd';
}

export interface SerialBridgePlugin {
  listPorts(): Promise<{ ports: Array<{ name?: string; path?: string; label?: string }> }>;
  connect(config: SerialConfig): Promise<void>;
  disconnect(): Promise<void>;
  startReading(): Promise<void>;
  stopReading(): Promise<void>;
}