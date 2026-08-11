# serial-bridge-plugin

Capacitor plugin used by this project.

## Platforms

- Web: Uses Web Serial API (macOS Chrome/Edge).
- Android: Uses usb-serial-for-android for USB serial data.
- iOS: Generic USB CDC serial is not supported by default; plugin returns a clear error message.
