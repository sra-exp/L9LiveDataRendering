#import <Capacitor/Capacitor.h>

CAP_PLUGIN(SerialBridgePlugin, "SerialBridge",
  CAP_PLUGIN_METHOD(listPorts, CAPPluginReturnPromise);
  CAP_PLUGIN_METHOD(connect, CAPPluginReturnPromise);
  CAP_PLUGIN_METHOD(disconnect, CAPPluginReturnPromise);
  CAP_PLUGIN_METHOD(startReading, CAPPluginReturnPromise);
  CAP_PLUGIN_METHOD(stopReading, CAPPluginReturnPromise);
)