# SSE Vault update policy

SSE Vault uses two update classes:

- **OTA**: JavaScript/TypeScript application source and static assets only.
- **Native APK**: Android/Kotlin plugins, Android manifest/configuration, permissions, Expo/native dependencies, build configuration, or any file not explicitly allowlisted for OTA.

The classifier in `scripts/classify-update.mjs` is intentionally conservative: unknown paths always require a full APK. This prevents a JavaScript-only update from being sent to a binary whose native runtime is incompatible.

## Important deployment requirement

The current updater downloads signed APKs from GitHub Releases. That mechanism is not an OTA engine. True OTA requires an `expo-updates` client embedded in the APK **and** a server implementing the Expo Updates protocol (manifest negotiation, runtime/platform filtering, immutable asset hosting, hashes, and rollback). GitHub Releases can remain the source of truth for published artifacts, while the existing Vercel backend can serve the protocol and proxy immutable release assets. Do not enable OTA publication until that server and a newly built native APK containing `expo-updates` have both been deployed and tested.

Native changes must continue to publish a signed APK through the existing GitHub Actions workflow. OTA releases must use the exact runtime version embedded in compatible APKs. Never publish an OTA update that changes Kotlin/native code, permissions, Android manifest entries, or native dependencies.

## Release notes

Write GitHub release descriptions in Markdown. The web download page and in-app update dialog render Markdown rather than showing raw Markdown syntax. Suggested structure:

```md
## What's New
- Added ...
- Improved ...

## Fixes
- Fixed ...

## Notes
- ...
```

## How releases reach users today (audit notes)

1. Bump `mobile/app.json` `expo.version` (and `package.json`, `src/config.ts`) and publish a GitHub release tagged `vX.Y.Z`, **or** run the *Build SSE Vault native app (APK)* workflow (blank version = `app.json` version). The version must be **higher** than what users have installed, otherwise the app will not offer it.
2. The workflow builds and signs the APK and attaches it to the release.
3. The web backend (`/api/apk/latest`) reports the latest release; the app compares it with its installed version, downloads the APK (progress bar, size check, re-used if already downloaded) and opens Android's installer.

There is currently **no OTA channel**: `scripts/classify-update.mjs` is not called by any workflow and the app does not embed `expo-updates`. Every change (including JS-only) ships as a new APK. Features that need no new native module (such as swipe actions and the floating navigation) stay OTA-eligible for the day OTA is enabled.

Deploy order when the backend API changes (e.g. archive support): **deploy the web app first**, then publish the APK.
