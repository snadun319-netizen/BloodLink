# BloodLink donor app

The Expo and React Native donor app supports English and Sinhala, registration, verification, requests, donation history, private notifications, and the blood bank directory. The checked-in manifests use Expo SDK 58 and React Native 0.88.

## Run locally

Use Node.js 24.3+ in the 24.x series and start the [backend](../backend/README.md). From `mobile-app/`:

```sh
npm ci
npm run web
```

Open the Expo preview, normally `http://localhost:8081`. Copy [`.env.example`](.env.example) to `.env.local` for overrides and restart Expo after changes.

- `EXPO_PUBLIC_API_URL` sets the API base including `/api`. Expo normally infers the development host. A physical phone needs the computer's reachable LAN address or a hosted API. Set the URL explicitly before exporting a web bundle for a wired-up demo.
- `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` enables browser maps. Restrict it to the relevant APIs and preview origins. Home address lookup uses Places and Geocoding. `EXPO_PUBLIC_GOOGLE_MAPS_MAP_ID` is optional for development.
- `EXPO_PUBLIC_SHOW_SCREEN_PICKER=false` hides the development screen switcher during a realistic demo.

## Location and native builds

The bank map shows saved institution pins. Directions request a fresh foreground position on tap and use the saved institution pin as the destination. Donors independently confirm a home pin and may opt in to a temporary foreground GPS fix for matching through Profile.

Use a compatible Expo Go build for supported development features, or build a custom native app for platform Maps keys and Firebase Cloud Messaging. Set `GOOGLE_MAPS_ANDROID_API_KEY` and `GOOGLE_MAPS_IOS_API_KEY` for the relevant custom build. Restrict Android keys to the application ID and signing SHA-1 and iOS keys to the bundle ID. The default ID is `lk.bloodlink.donor`. Supply the ignored Firebase native configuration files to enable FCM and rebuild after changes. See the [integration guide](../docs/release-integration.md).

## Checks

```sh
npm run lint
npm run format:check
npm run type-check
npm test
npm run build:check
```

For map, profile, and activity browser checks, export from `mobile-app/`:

```sh
npx expo export --platform web --output-dir ../.qa-private/mobile-map-export
npm run test:maps-browser
npm run test:profile-browser
npm run test:activity-browser
```

Set `CHROMIUM_PATH` to an installed Chrome or Chromium if needed. These checks use synthetic API responses and a simulated Maps SDK by default. `MAPS_LIVE=1` enables the separate real Google Maps check with synthetic bank data. Verify push delivery and native Maps on physical devices with the appropriate configuration.

See the [authentication components](src/components/auth/README.md) and [UI component gallery](src/components/ui/README.md) for isolated development checks.
