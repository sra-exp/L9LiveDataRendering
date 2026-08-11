package com.example.serialbridge;

import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.hoho.android.usbserial.driver.UsbSerialDriver;
import com.hoho.android.usbserial.driver.UsbSerialPort;
import com.hoho.android.usbserial.driver.UsbSerialProber;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "SerialBridge")
public class SerialBridgePlugin extends Plugin {

    private UsbSerialPort port;
    private UsbDeviceConnection connection;
    private int baudRate = 115200;
    private int dataBits = 8;
    private int stopBits = UsbSerialPort.STOPBITS_1;
    private int parity = UsbSerialPort.PARITY_NONE;

    private volatile boolean keepReading = false;
    private ExecutorService ioExecutor;

    @PluginMethod
    public void listPorts(PluginCall call) {
        try {
            UsbManager manager = (UsbManager) getContext().getSystemService(UsbManager.class);
            List<UsbSerialDriver> drivers = UsbSerialProber.getDefaultProber().findAllDrivers(manager);
            JSObject result = new JSObject();
            JSArray ports = new JSArray();

            for (UsbSerialDriver d : drivers) {
                UsbDevice dev = d.getDevice();
                JSObject p = new JSObject();
                p.put("name", dev.getDeviceName());
                p.put("path", dev.getDeviceName());
                p.put("label", String.format("VID:%04x PID:%04x", dev.getVendorId(), dev.getProductId()));
                ports.put(p);
            }

            result.put("ports", ports);
            call.resolve(result);
        } catch (Exception ex) {
            call.reject("Port listing failed", ex);
        }
    }

    @PluginMethod
    public void connect(PluginCall call) {
        try {
            baudRate = call.getInt("baudRate", 115200);
            dataBits = call.getInt("dataBits", 8);
            stopBits = call.getInt("stopBits", 1) == 2 ? UsbSerialPort.STOPBITS_2 : UsbSerialPort.STOPBITS_1;

            String parityStr = call.getString("parity", "none");
            if ("odd".equalsIgnoreCase(parityStr)) {
                parity = UsbSerialPort.PARITY_ODD;
            } else if ("even".equalsIgnoreCase(parityStr)) {
                parity = UsbSerialPort.PARITY_EVEN;
            } else {
                parity = UsbSerialPort.PARITY_NONE;
            }

            UsbManager manager = (UsbManager) getContext().getSystemService(UsbManager.class);
            List<UsbSerialDriver> drivers = UsbSerialProber.getDefaultProber().findAllDrivers(manager);

            if (drivers.isEmpty()) {
                call.reject("No USB serial device found");
                return;
            }

            UsbSerialDriver driver = drivers.get(0);
            UsbDevice device = driver.getDevice();
            connection = manager.openDevice(device);
            if (connection == null) {
                call.reject("Cannot open USB device. Grant USB permission and reconnect.");
                return;
            }

            port = driver.getPorts().get(0);
            port.open(connection);
            port.setParameters(baudRate, dataBits, stopBits, parity);
            try {
                port.setDTR(true);
                port.setRTS(true);
            } catch (Exception ignored) {
            }
            call.resolve();
        } catch (Exception ex) {
            call.reject("Connect failed", ex);
        }
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        try {
            stopReadingInternal();
            if (port != null) {
                port.close();
            }
            if (connection != null) {
                connection.close();
            }
            port = null;
            connection = null;
            call.resolve();
        } catch (Exception ex) {
            call.reject("Disconnect failed", ex);
        }
    }

    @PluginMethod
    public void startReading(PluginCall call) {
        if (port == null) {
            call.reject("Port is not connected");
            return;
        }

        if (keepReading) {
            call.resolve();
            return;
        }

        keepReading = true;
        ioExecutor = Executors.newSingleThreadExecutor();
        ioExecutor.submit(() -> {
            byte[] buffer = new byte[256];
            StringBuilder lineBuffer = new StringBuilder();

            while (keepReading) {
                try {
                    int read = port.read(buffer, 200);
                    if (read > 0) {
                        String chunk = new String(buffer, 0, read, StandardCharsets.UTF_8);
                        lineBuffer.append(chunk);

                        int idx;
                        while ((idx = lineBuffer.indexOf("\n")) >= 0) {
                            String line = lineBuffer.substring(0, idx).replace("\r", "");
                            lineBuffer.delete(0, idx + 1);
                            JSObject payload = new JSObject();
                            payload.put("line", line);
                            notifyListeners("serialData", payload);
                        }
                    }
                } catch (Exception ignored) {
                }
            }
        });

        call.resolve();
    }

    @PluginMethod
    public void stopReading(PluginCall call) {
        stopReadingInternal();
        call.resolve();
    }

    private void stopReadingInternal() {
        keepReading = false;
        if (ioExecutor != null) {
            ioExecutor.shutdownNow();
            ioExecutor = null;
        }
    }
}
