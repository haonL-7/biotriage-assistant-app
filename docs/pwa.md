# Web / PWA build (iPhone without the App Store)

Live at <https://haonl-7.github.io/bioTriage/app/pwa/> (deployed from the site repo's
`app/pwa/` folder, which the site build copies to gh-pages).

## What works / what doesn't

Works in iPhone Safari (and as an installed PWA): Ask (extractive retrieval over the bundled
30,501-paper corpus), Star map, Library, My, history, note import.
Does not work on web: on-device LLM (`llama.rn` is native) and SE-100M ONNX inference
(`onnxruntime` is stubbed on web) — the Cell tab shows the web notice.

## Why the first PWA crashed on iPhone (and the fix)

The first web export inlined the full 33 MB Aella corpus (29,998 docs) into the single JS
bundle (34 MB) and built the 30,501-doc index at startup. On iPhone Safari / standalone PWA
that is enough memory pressure for WebKit to kill and reload the page.

Fix: `src/data/corpus.web.ts` (platform-specific module picked by Metro for web) loads only
the 10 site corpus JSONs (503 docs); all imports of the corpus module are extensionless so
web resolves to `corpus.web.ts` and native keeps `corpus.ts` (30,501 docs). The web bundle
dropped from 34 MB to 2 MB (dist total 6.5 MB) and the index is 503 docs.

## Runtime corpus (30k papers without bundling them)

The web build starts with the 503 bundled site docs for an instant first paint, then
`loadWebCorpus()` (in `src/data/corpus.web.ts`, called from `useCorpusUpdate`) fetches the
site's sharded search index on the same origin:

    <site>/search/data/manifest.json + part-000.json ... part-015.json   (16 shards, ~12.8 MB, ~30.7k papers)

Records are snippet-level (`{i,t,y,d,g,a,s}`), mapped to `CorpusDoc` and installed via
`setCorpusSnapshot`; `getCorpusStats().total` becomes 30,743 and the AskScreen effect rebuilds
the index for the full corpus. `sw.js` caches `/search/data/` too (cache-first), so offline
search also covers the 30k corpus once loaded. If the fetch fails (offline / not deployed) the
app silently keeps the 503 bundled docs. Measured JS heap after load: ~161 MB (headless
Chromium) — far below the old 34 MB bundle + full-abstract corpus.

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

Cache version: bump `CACHE` in `scripts/pwa-assets/sw.js` (e.g. `baiwen-pwa-v2`) when shipping a new
bundle so installed PWAs refresh.

## Reproducible build

```bash
npx expo export --platform web --clear
node scripts/pwa-postprocess.js          # copies scripts/pwa-assets/{manifest.webmanifest,sw.js,icons} into dist/, patches index.html
# copy dist/* -> <site repo>/app/pwa/   (git add -f app/pwa/assets/node_modules — that path matches the node_modules gitignore rule)
```

The current PWA uses `CACHE = 'baiwen-pwa-v2'` in `scripts/pwa-assets/sw.js`.
