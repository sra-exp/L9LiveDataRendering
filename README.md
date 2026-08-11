# USB Serial Logger (HTML UI + Capacitor)

This project gives you a shared HTML UI where you can:

- Configure serial parameters (baud rate, parity, stop bits, data bits, optional port name).
- Start and stop serial reading.
- View incoming stream data.
- Append each line to a txt file.
- Optionally push each line to a REST endpoint.

## Architecture

- UI: `www/index.html`, `www/styles.css`, `www/app.js`
- Native bridge: `serial-bridge-plugin`
  - Web (macOS Chrome/Edge): Web Serial API
  - Android: usb-serial-for-android
  - iOS: unsupported for generic USB CDC by default (MFi/ExternalAccessory required)

## 1) Install dependencies

```bash
npm install
```

## 2) Run on macOS browser (quick test)

```bash
npm run start
```

Open:

- `http://localhost:5173`

Notes:
- Use Chrome or Edge for Web Serial API support.
- Click **Connect** and choose your board serial device.
- Click **Start Reading**.
- Click **Download TXT** to save buffered data to txt.

## 3) Run as Android app

```bash
npm run cap:sync
npx cap add android
npm run cap:sync
npm run cap:android
```

In Android Studio:
- Build and run on phone/tablet with USB host support.
- Grant USB permission when prompted.

TXT file location (Android):
- App Documents folder using Capacitor Filesystem.

## 4) Run as iOS app

```bash
npx cap add ios
npm run cap:sync
npm run cap:ios
```

Important iOS limitation:
- Generic USB CDC serial boards are not supported directly on iOS.
- Current iOS plugin intentionally returns a clear unsupported message.
- If your device is MFi and exposes ExternalAccessory protocols, plugin can be extended for that protocol.

## Endpoint push payload

When endpoint push is enabled, each line sends:

```json
{
  "timestamp": "2026-08-05T12:34:56.000Z",
  "payload": "line data"
}
```

## Suggested production hardening

- Add reconnect and exponential backoff logic.
- Add endpoint batch mode to reduce network requests.
- Add log rotation by date/size.
- Add binary framing/parser when board does not send newline-delimited data.
