// Postinstall patch for onnxruntime-react-native: its android/build.gradle uses AGP's removed VersionNumber
// (Gradle 9 / AGP 9 in the Expo SDK 58 template) to gate an RN<0.71 branch. RN here is 0.88, so disable the branch.
const fs = require("fs");
const path = require("path");
const f = path.join(__dirname, "..", "node_modules", "onnxruntime-react-native", "android", "build.gradle");
if (!fs.existsSync(f)) { console.log("patch-ort: onnxruntime-react-native not installed, skip"); process.exit(0); }
let s = fs.readFileSync(f, "utf8");
const re = /if \(VersionNumber\.parse\(REACT_NATIVE_VERSION\) < VersionNumber\.parse\("0\.71"\)\) \{/;
if (re.test(s)) { s = s.replace(re, "if (false) {"); fs.writeFileSync(f, s); console.log("patch-ort: patched VersionNumber check"); }
else console.log("patch-ort: nothing to patch");
