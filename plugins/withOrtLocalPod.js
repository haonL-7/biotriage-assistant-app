// Expo config plugin: local onnxruntime-c pod for iOS.
//
// ONNX Runtime's CocoaPods binary host (download.onnxruntime.ai) is currently broken: it
// serves a *.azureedge.net certificate, so `pod install` fails with
//   curl: (60) no alternative certificate subject name matches 'download.onnxruntime.ai'
// (microsoft/onnxruntime#34408, open). Until the host is fixed, rebuild the onnxruntime-c
// pod locally from the official Microsoft.ML.OnnxRuntime NuGet package (same 1.30.0
// xcframework + headers), which is the workaround confirmed on EAS Build in that issue.
//
// This plugin runs during `expo prebuild` for iOS (on the EAS macOS worker):
//   1. downloads microsoft.ml.onnxruntime.1.30.0.nupkg from nuget.org
//   2. extracts runtimes/ios/native/onnxruntime.xcframework.zip -> vendor/onnxruntime-c/
//   3. copies the public headers into vendor/onnxruntime-c/Headers/
//   4. writes vendor/onnxruntime-c/onnxruntime-c.podspec.json
//   5. adds  pod 'onnxruntime-c', :path => '../vendor/onnxruntime-c'  to the Podfile
const { withPodfile, withDangerousMod } = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");

const ORT_VERSION = "1.30.0";
const NUPKG_URL =
  "https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/" + ORT_VERSION +
  "/microsoft.ml.onnxruntime." + ORT_VERSION + ".nupkg";

const PODSPEC = {
  "name": "onnxruntime-c",
  "version": "1.30.0",
  "authors": {
    "ONNX Runtime": "onnxruntime@microsoft.com"
  },
  "license": {
    "type": "MIT",
    "file": "LICENSE"
  },
  "homepage": "https://github.com/microsoft/onnxruntime",
  "source": {
    "http": "file:///dev/null"
  },
  "summary": "ONNX Runtime C/C++ Pod",
  "platforms": {
    "ios": "15.1",
    "osx": "14.0"
  },
  "vendored_frameworks": "onnxruntime.xcframework",
  "static_framework": true,
  "weak_frameworks": [
    "CoreML"
  ],
  "ios": {
    "frameworks": [
      "CoreFoundation",
      "Foundation",
      "Network",
      "Security",
      "SystemConfiguration",
      "UIKit"
    ]
  },
  "osx": {
    "frameworks": [
      "CoreFoundation",
      "Foundation",
      "IOKit",
      "Network",
      "Security",
      "SystemConfiguration"
    ]
  },
  "source_files": "Headers/*.h",
  "preserve_paths": [
    "LICENSE"
  ],
  "description": "A pod for the ONNX Runtime C/C++ library.",
  "libraries": "c++",
  "pod_target_xcconfig": {
    "OTHER_CPLUSPLUSFLAGS": "-fvisibility=hidden -fvisibility-inlines-hidden"
  }
};

function ensureVendor(projectRoot) {
  const vendorDir = path.join(projectRoot, "vendor", "onnxruntime-c");
  if (fs.existsSync(path.join(vendorDir, "onnxruntime.xcframework"))) {
    console.log("withOrtLocalPod: vendor/onnxruntime-c already present");
    return;
  }
  if (process.platform !== "darwin" && process.platform !== "linux") {
    console.log("withOrtLocalPod: skipping (not macOS/Linux)");
    return;
  }
  console.log("withOrtLocalPod: fetching Microsoft.ML.OnnxRuntime " + ORT_VERSION + " from nuget.org ...");
  fs.mkdirSync(vendorDir, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ort-"));
  const nupkg = path.join(tmpDir, "ort.nupkg");
  execFileSync("curl", ["-fL", "--retry", "3", "--retry-delay", "2", "-sS", "-o", nupkg, NUPKG_URL], { stdio: "inherit" });
  execFileSync("unzip", ["-o", "-q", nupkg, "runtimes/ios/native/onnxruntime.xcframework.zip", "LICENSE", "-d", tmpDir], { stdio: "inherit" });
  execFileSync("unzip", ["-o", "-q", path.join(tmpDir, "runtimes/ios/native/onnxruntime.xcframework.zip"), "-d", vendorDir], { stdio: "inherit" });
  const license = path.join(tmpDir, "LICENSE");
  if (fs.existsSync(license)) fs.copyFileSync(license, path.join(vendorDir, "LICENSE"));
  const headersSrc = path.join(vendorDir, "onnxruntime.xcframework", "ios-arm64", "onnxruntime.framework", "Headers");
  const headersDst = path.join(vendorDir, "Headers");
  fs.mkdirSync(headersDst, { recursive: true });
  for (const f of fs.readdirSync(headersSrc)) {
    if (f.endsWith(".h")) fs.copyFileSync(path.join(headersSrc, f), path.join(headersDst, f));
  }
  fs.writeFileSync(path.join(vendorDir, "onnxruntime-c.podspec.json"), JSON.stringify(PODSPEC, null, 2), "utf8");
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log("withOrtLocalPod: vendored onnxruntime-c " + ORT_VERSION + " -> " + vendorDir);
}

function addPodToPodfile(contents) {
  if (contents.indexOf("onnxruntime-c") !== -1) return contents;
  const line = "  pod 'onnxruntime-c', :path => '../vendor/onnxruntime-c'\n";
  if (/use_expo_modules!\s*\n/.test(contents)) {
    return contents.replace(/(use_expo_modules!\s*\n)/, "$1" + line);
  }
  return contents.replace(/(target\s+['"][^'"]+['"]\s+do\s*\n)/, "$1" + line);
}

module.exports = function withOrtLocalPod(config) {
  config = withDangerousMod(config, ["ios", async (cfg) => {
    ensureVendor(cfg.modRequest.projectRoot);
    return cfg;
  }]);
  config = withPodfile(config, (cfg) => {
    cfg.modResults.contents = addPodToPodfile(cfg.modResults.contents);
    return cfg;
  });
  return config;
};

module.exports._test = { addPodToPodfile };
