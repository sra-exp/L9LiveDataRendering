import Foundation
import Capacitor

@objc(SerialBridgePlugin)
public class SerialBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SerialBridgePlugin"
    public let jsName = "SerialBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "listPorts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disconnect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startReading", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopReading", returnType: CAPPluginReturnPromise)
    ]

    @objc func listPorts(_ call: CAPPluginCall) {
        call.resolve(["ports": []])
    }

    @objc func connect(_ call: CAPPluginCall) {
        call.reject("Generic USB CDC serial is not available on iOS without ExternalAccessory support and MFi-certified hardware.")
    }

    @objc func disconnect(_ call: CAPPluginCall) {
        call.resolve()
    }

    @objc func startReading(_ call: CAPPluginCall) {
        call.reject("Not supported on iOS for generic USB serial devices.")
    }

    @objc func stopReading(_ call: CAPPluginCall) {
        call.resolve()
    }
}