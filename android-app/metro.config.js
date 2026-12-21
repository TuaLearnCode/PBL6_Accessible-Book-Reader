const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// .tools/ chứa Emscripten SDK + OpenCV (modules/docscan/wasm/build-wasm.ps1), không thuộc bundle của app.
const tools = path.join(__dirname, '.tools').replace(/[/\\]/g, '[/\\\\]');
config.resolver.blockList = [new RegExp(`${tools}[/\\\\].*`), ...[].concat(config.resolver.blockList ?? [])];

module.exports = config;
