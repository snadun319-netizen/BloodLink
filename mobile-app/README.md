# Mobile App (React Native + TypeScript)

Run commands from `mobile-app`, with the backend running in a separate terminal
on port 4000. There is no npm application at the repository root.

```sh
npm ci
npm run lint
npm run format:check
npm run type-check
npm test
npm run build:check
npm start
```

Available quality and test scripts:
- `npm run lint` / `npm run lint:fix` — ESLint (`eslint-config-expo/flat`) across TypeScript, TSX, and test scripts.
- `npm run format:check` / `npm run format` — Prettier formatting verification.
- `npm run type-check` — TypeScript `tsc --noEmit` validation.
- `npm test` / `npm run test:watch` / `npm run test:coverage` — Node built-in test runner executing all automated suites (`auth`, `requests`, `fcm`, `timezone-eligibility`, `features`, `profile`, `activity`, `maps`, `pdf`, `ui`, `sign-out`).
- `npm run build:check` — Expo web export validation (ensures Metro bundles cleanly without native-only import leaks).

Native push notifications (FCM) require a custom native build (`expo prebuild` / EAS Build) with `google-services.json` (Android) and `GoogleService-Info.plist` (iOS) excluded from Git. Browser previews and Expo Go use safe stubs or synthetic adapter tests; real device push delivery requires physical device testing.

Scan the QR code with a compatible Expo Go app on a phone connected to the same
network as your computer. The API client uses the Expo development host on port
4000 automatically. To override it, set `EXPO_PUBLIC_API_URL` in a local `.env`
file, for example `http://192.168.1.10:4000/api`, and restart Expo.

If Windows PowerShell reports that `npm.ps1` cannot run because scripts are
disabled, use `npm.cmd` instead:

```powershell
npm.cmd ci
npm.cmd run type-check
npm.cmd start -- --clear
```

After pulling dependency changes, install again before starting Expo. Missing
`expo-document-picker` or `react-native-safe-area-context` prevents bundling,
even when the Profile screen is not open, because it is imported at startup.

The app uses the backend for authentication, home data, donor profiles, requests,
history, notifications and blood bank locations/stock. Some feature folders retain
explicit mock helpers for isolated development; do not treat those helpers as
production data. The separate `web-dashboard` contains the institution and super
admin workspaces. Start with [the repository guide](../AGENTS.md) for the current
architecture and permission rules.

## Blood bank map

The Blood Banks screen renders a real interactive map, with pins from the bank
coordinates saved through the administration dashboard. Search, district and stock
filters affect both the map and list. Select a pin or **View on map** to see that
bank's details and stock. **Directions** opens Google Maps at its exact saved pin.
The **Blood bank** selector chooses one institution by its unique ID. Selecting
Ratnapura Regional Blood Bank shows its records only; Balangoda remains a separate
bank even though both are in Ratnapura district. **All blood banks** restores the
directory. District, group and stock-level filters are separate controls under
**Filters**. Each selected bank shows all eight blood groups with its own reported
units and update time. Missing stock is labelled **Not reported**, rather than zero.
Banks without valid coordinates stay in the list without an invented map pin.
No device-location permission is needed just to view these bank locations.

### Browser preview (the current testing target)

Create ignored `.env.local` using `.env.example`. Set
`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` to the existing dashboard Maps JavaScript key;
`EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID` is optional (development fallback: `DEMO_MAP_ID`).
The key is client-side configuration and must be restricted in Google Cloud.
Include the exact preview origin in its allowed websites, usually
`http://localhost:8081/*` and `http://127.0.0.1:8081/*`, plus the actual LAN origin
if you use one. Maps JavaScript API and billing must be enabled in that project.
Keep the working dashboard key restrictions intact when adding preview origins.

Restart Expo after setting or changing the key:

```powershell
npm.cmd start -- --clear --port 8081
```

Open the browser preview from Expo, or visit `http://localhost:8081`. The native
maps package is isolated from the web bundle: `.web.tsx` uses Maps JavaScript,
while the default component uses `react-native-maps` on Android/iOS.

### Native development/release builds

Use separate Android/iOS keys from the same Google Cloud project. A key restricted
to websites cannot also authorize a native app. Set `GOOGLE_MAPS_ANDROID_API_KEY`
and/or `GOOGLE_MAPS_IOS_API_KEY` in the local/build environment. `app.config.js`
passes them to the maps config plugin; it preserves existing application IDs and
otherwise uses `lk.bloodlink.donor`. Enable Maps SDK for Android/iOS as applicable,
restrict Android to the package and signing SHA-1, and restrict iOS to its bundle
identifier. Native configuration changes require a new native build.

Expo Go uses its bundled map SDK. iOS uses Apple Maps unless running a configured
custom Google Maps native build. This change was verified in the browser; native
SDK rendering/signing requires a device or emulator build to verify separately.

References: [Expo map setup](https://docs.expo.dev/versions/latest/sdk/map-view/),
[Google platform key restrictions](https://developers.google.com/maps/api-security-best-practices),
[coordinate-based directions URLs](https://developers.google.com/maps/documentation/urls/guide).

### Map checks

```powershell
npm.cmd run type-check
npm.cmd run test:maps
npx.cmd expo export --platform web --output-dir ../.qa-private/mobile-map-export
$env:CHROMIUM_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node tests/banks-browser.mjs
```

The browser check serves the export on `127.0.0.1:8081` and uses synthetic bank
records and a simulated Maps SDK. It does not alter real accounts. For a separate
real Google/key/origin check, set `$env:MAPS_LIVE = '1'` before running it; this
makes real Google requests and still uses synthetic bank data. Set `MAP_TEST_PORT`
to a free port if needed. Neither credentials nor export artifacts belong in Git.
Screenshots/exports are stored under ignored `.qa-private/`.
To check an already-running Expo browser preview instead of serving the export,
set `$env:MAP_PREVIEW_URL = 'http://localhost:8081'` for the browser test.

## UI preview

`npm run web` opens a browser preview of the donor app. Home and Profile retain
the approved red emergency card, dark eligibility panel, paired statistics,
verification cards, and bottom navigation. Typography, text wrapping, contrast,
and touch targets are refined within that design. The Profile theme control
supports both light and dark appearances.

The development screen switcher is visible by default in Expo development mode.
Tap the **Screens** button near the bottom-right corner and select any screen
to preview it without completing preceding forms. This changes the displayed
screen; real sign-in, registration, and verification still use the backend.
For unobstructed screenshots, set `EXPO_PUBLIC_SHOW_SCREEN_PICKER=false` in the
mobile app's local `.env` and restart Expo. The switcher is hidden in production.
