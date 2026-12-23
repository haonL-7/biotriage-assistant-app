// Postinstall patches for onnxruntime-react-native (my-app node_modules):
// 1) android/build.gradle uses AGP's removed VersionNumber to gate an RN<0.71 branch
//    (Gradle 9 / AGP 9 in the Expo SDK 58 template). RN here is 0.88 -> disable the branch.
// 2) ios/OnnxruntimeModule.mm still casts the legacy RCTCxxBridge, which React Native 0.88
//    (new architecture only) no longer declares: the iOS build fails with
//    "unknown type name 'RCTCxxBridge'". Patch the module into a TurboModule with JSI bindings
//    (RCTTurboModuleWithJSIBindings) so React Native hands it the jsi::Runtime directly.
//    Mirrors microsoft/onnxruntime#34593 (tested RN 0.88.2 / Expo SDK 58 / iOS).
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "node_modules", "onnxruntime-react-native");
if (!fs.existsSync(ROOT)) {
  console.log("patch-ort: onnxruntime-react-native not installed, skip");
  process.exit(0);
}

// ---- 1) android/build.gradle ----
const gradle = path.join(ROOT, "android", "build.gradle");
if (fs.existsSync(gradle)) {
  let s = fs.readFileSync(gradle, "utf8");
  const re = /if \(VersionNumber\.parse\(REACT_NATIVE_VERSION\) < VersionNumber\.parse\("0\.71"\)\) \{/;
  if (re.test(s)) {
    s = s.replace(re, "if (false) {");
    fs.writeFileSync(gradle, s);
    console.log("patch-ort: patched android VersionNumber check");
  }
}

// ---- 2) ios/OnnxruntimeModule.mm ----
const ios = path.join(ROOT, "ios", "OnnxruntimeModule.mm");
if (fs.existsSync(ios)) {
  const s = fs.readFileSync(ios, "utf8");
  if (s.indexOf("RCTTurboModuleWithJSIBindings") !== -1) {
    console.log("patch-ort: iOS module already patched");
  } else if (s.indexOf("RCTCxxBridge") !== -1) {
    fs.writeFileSync(ios, "// Copyright (c) Microsoft Corporation. All rights reserved.\n// Licensed under the MIT License.\n\n#import \"OnnxruntimeModule.h\"\n#include \"JsiMain.h\"\n\n#import <Foundation/Foundation.h>\n#import <React/RCTLog.h>\n#import <ReactCommon/RCTTurboModule.h>\n#import <ReactCommon/RCTTurboModuleWithJSIBindings.h>\n#import <jsi/jsi.h>\n\n// React Native 0.88 removed the legacy bridge. Declaring the module as a\n// TurboModule makes React Native hand it the JS runtime when JS first touches\n// NativeModules.Onnxruntime, so no `install()` call through the bridge is needed.\n// Mirrors microsoft/onnxruntime#34593 (tested with RN 0.88.2 + Expo SDK 58).\n@interface OnnxruntimeModule () <RCTTurboModule, RCTTurboModuleWithJSIBindings>\n@end\n\n@implementation OnnxruntimeModule\n\nstatic std::shared_ptr<onnxruntimejsi::Env> env;\n\nRCT_EXPORT_MODULE(Onnxruntime)\n\n- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:\n    (const facebook::react::ObjCTurboModule::InitParams&)params {\n  return std::make_shared<facebook::react::ObjCTurboModule>(params);\n}\n\n- (void)installJSIBindingsWithRuntime:(facebook::jsi::Runtime&)runtime\n                          callInvoker:(const std::shared_ptr<facebook::react::CallInvoker>&)callInvoker {\n  try {\n    env = onnxruntimejsi::install(runtime, callInvoker);\n  } catch (const std::exception& e) {\n    RCTLogError(@\"Onnxruntime JSI install failed: %s\", e.what());\n  }\n}\n\n- (void)dealloc {\n  env.reset();\n}\n\n@end\n");
    console.log("patch-ort: patched iOS module -> TurboModule JSI bindings");
  } else {
    console.log("patch-ort: iOS module has unexpected content, skipped");
  }
}
