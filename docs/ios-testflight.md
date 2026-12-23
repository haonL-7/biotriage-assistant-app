# iOS (TestFlight) — route B

Goal: get a native iOS build onto testers' iPhones through TestFlight before deciding on an
App Store release.

## Prerequisites

- **Apple Developer Program** (99 USD / year; individual account is fine, an organization
  account needs a D-U-N-S number). Only the account owner can create certificates / App Store
  Connect records.
- An **Expo account** (free) for EAS Build — builds run in Expo's macOS workers, so no Mac is
  required locally. A Mac + Xcode also works (`npx expo run:ios`).
- An App Store Connect app record with bundle id `com.biotriagelocal.app`.

## One-time setup (needs the accounts above)

```bash
npm i -g eas-cli
eas login
eas init                      # links this repo to an EAS project (writes extra.eas.projectId)
eas credentials -p ios        # lets EAS create the distribution certificate + provisioning profile
```

`eas.json` in this repo defines:

- `preview` — internal distribution (ad hoc; register test device UDIDs with `eas device:create`)
- `production` — App Store / TestFlight build (auto-increments build number on EAS)

## Build + TestFlight

```bash
eas build -p ios --profile preview      # quick device test (ad hoc)
eas build -p ios --profile production   # App Store build -> then submit
eas submit -p ios --latest              # uploads to App Store Connect -> TestFlight
```

Then add testers in App Store Connect (internal up to 100, external up to 10,000 via a public
link; external builds go through a lighter Beta App Review, valid 90 days).

## What is already iOS-ready in the code

- Expo SDK 58 / RN 0.88 app; `app.json` has `ios.bundleIdentifier` + `supportsTablet`.
- Keyboard handling branches on `Platform.OS === "ios"` (`keyboardWillShow/Hide`).
- Android-only features (APK self-update, `expo-intent-launcher`, translation / semantic model
  downloads) return `null` on non-Android platforms; they are simply hidden on iOS.
- `app.json` `ios.infoPlist`: `ITSAppUsesNonExemptEncryption=false` (HTTPS only),
  `UIFileSharingEnabled` + `LSSupportsOpeningDocumentsInPlace` so `.gguf` / `.onnx` can be
  dropped into the app's Documents folder from the Files app.

## The known iOS blocker (patched in postinstall)

`onnxruntime-react-native` 1.24.3 does **not** compile on iOS with RN 0.88 (new architecture
only): `ios/OnnxruntimeModule.mm` casts the legacy `RCTCxxBridge`, which RN 0.88 no longer
declares ("unknown type name 'RCTCxxBridge'"). Upstream issue:
<https://github.com/microsoft/onnxruntime/issues/34593> (still open; reported on RN 0.88.2 /
Expo SDK 58 / EAS development build / iPhone 17, CPU provider).

`scripts/patch-ort.js` (already wired as `postinstall`) now also patches that file into a
TurboModule with JSI bindings (`RCTTurboModuleWithJSIBindings`), mirroring the diff in the
issue: RN hands the module the `jsi::Runtime` when `NativeModules.Onnxruntime` is first
accessed, so the legacy `install()` bridge call is no longer needed. This has **not** been
compiled here (no macOS / EAS login on this machine) — the first iOS build must verify it.

`llama.rn` 0.13 ships a prebuilt `rnllama.xcframework` for iOS and needs `pod install`
(EAS does this automatically).

## App Review notes

- Model weights are downloaded as **data** at runtime (not executable code) — guideline 2.5.2
  is not an issue; the app still works offline for search/Q&A without them.
- Medical framing: the in-app disclaimer ("not medical advice / research assistance only")
  must stay visible; avoid "diagnosis / treatment" wording in the listing.
- Privacy: no account, no uploads — App Privacy can be "Data Not Collected".
- STATE SE-100M is **non-commercial** (Arc Research Institute State Model Non-Commercial
  License). A free app is fine; any paid/IAP version must clear the licence first.

## The second iOS blocker (fixed): onnxruntime-c pod host is broken

First EAS iOS simulator build (`eas build -p ios --profile simulator`) failed in `pod install`:

    curl: (60) SSL: no alternative certificate subject name matches target host name 'download.onnxruntime.ai'

`download.onnxruntime.ai` serves a `*.azureedge.net` certificate and 404s all pod archives
(microsoft/onnxruntime#34408, open). Workaround (from that issue, confirmed on EAS):
`plugins/withOrtLocalPod.js` (registered in `app.json`) runs during prebuild on the macOS
worker and

1. downloads `microsoft.ml.onnxruntime.1.30.0.nupkg` from nuget.org (official Microsoft build),
2. extracts `runtimes/ios/native/onnxruntime.xcframework.zip` to `vendor/onnxruntime-c/`,
3. copies the public headers to `vendor/onnxruntime-c/Headers/` and writes
   `onnxruntime-c.podspec.json`,
4. inserts `pod 'onnxruntime-c', :path => '../vendor/onnxruntime-c'` into the Podfile.

`vendor/` is gitignored (242 MB extracted) and fetched at build time.

After this, **the EAS iOS simulator build succeeds** (Build Succeeded, 2026-12-23):
<https://expo.dev/accounts/biotriage/projects/biotriage-local/builds/c85151ef-92bb-491b-a99d-c80aacee9530>
That verifies the code compiles for iOS with RN 0.88 / SDK 58 together with llama.rn 0.13 and the
patched onnxruntime-react-native. It is a simulator artifact: running it needs a Mac; runtime
behaviour on a device is still to be verified.

Remove this workaround once `download.onnxruntime.ai` is fixed upstream.
