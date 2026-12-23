// Post-process an `npx expo export --platform web` output into an installable PWA.
// Usage: node scripts/pwa-postprocess.js [distDir]
// Adds manifest.webmanifest, sw.js, icons/ and injects the manifest / apple meta tags /
// service-worker registration into index.html. Icons and sw.js live in scripts/pwa-assets/.
const fs = require("fs");
const path = require("path");

const dist = process.argv[2] || path.join(__dirname, "..", "dist");
const assets = path.join(__dirname, "pwa-assets");

if (!fs.existsSync(path.join(dist, "index.html"))) {
  console.error("pwa-postprocess: " + dist + "/index.html not found - run expo export first");
  process.exit(1);
}

fs.mkdirSync(path.join(dist, "icons"), { recursive: true });
for (const f of fs.readdirSync(path.join(assets, "icons"))) {
  fs.copyFileSync(path.join(assets, "icons", f), path.join(dist, "icons", f));
}
for (const f of ["manifest.webmanifest", "sw.js"]) {
  fs.copyFileSync(path.join(assets, f), path.join(dist, f));
}

let html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
html = html.replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />');
if (html.indexOf("manifest.webmanifest") === -1) {
  html = html.replace("</head>", `  <link rel="manifest" href="./manifest.webmanifest" />
    <meta name="theme-color" content="#0b1026" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="拜文" />
    <link rel="apple-touch-icon" href="./icons/apple-touch-icon.png" />
  </head>`);
  html = html.replace("</body>", `  <script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
      });
    }
  </script>
  </body>`);
}
fs.writeFileSync(path.join(dist, "index.html"), html, "utf8");
console.log("pwa-postprocess: manifest/sw/icons written, index.html patched (" + dist + ")");
