# Web / PWA build (iPhone without the App Store)

Live at <https://haonl-7.github.io/bioTriage/app/pwa/> (deployed from the site repo's
`app/pwa/` folder, which the site build copies to gh-pages).

## What works / what doesn't

Works in iPhone Safari (and as an installed PWA): Ask (extractive retrieval over the bundled
30,501-paper corpus), Star map, Library, My, history, note import.
Does not work on web: on-device LLM (`llama.rn` is native) and SE-100M ONNX inference
(`onnxruntime` is stubbed on web) — the Cell tab shows the web notice.

## How it was built

```bash
# app.json: experiments.baseUrl = "/bioTriage/app/pwa"   (subpath hosting; prefixes /assets and /_expo)
npx expo export --platform web --clear
# PWA post-processing of dist/ (done once, files live in the site repo's app/pwa/):
#   - manifest.webmanifest (name 拜文 App, standalone, theme #1a5083, icons 192/512)
#   - icons/icon-192.png, icon-512.png, apple-touch-icon.png (from assets/icon.png)
#   - sw.js: cache-first for /_expo/ and /assets/, network-first for the HTML shell
#   - index.html: manifest link, theme-color, apple-mobile-web-app-* meta, apple-touch-icon,
#     viewport-fit=cover, service-worker registration
# then copy dist/* -> <site repo>/app/pwa/
```

`lang.ts` falls back to the device language (`navigator.language`) when no
`biotriage.lang` preference is stored, so the PWA opens in English on non-Chinese phones.

Cache version: bump `CACHE` in `app/pwa/sw.js` (e.g. `baiwen-pwa-v2`) when shipping a new
bundle so installed PWAs refresh.
