// Extend Metro's asset extensions so the bundled e5 tokenizer/vector assets can be required.
const { getDefaultConfig } = require("expo/metro-config");
const config = getDefaultConfig(__dirname);
for (const ext of ["bin", "f32", "txt"]) { if (!config.resolver.assetExts.includes(ext)) config.resolver.assetExts.push(ext); }
module.exports = config;
