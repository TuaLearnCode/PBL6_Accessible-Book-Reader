// Gói web/scanner/ (+ engine docdetect_v3 wasm nếu đã build) thành một chuỗi HTML cho WebView của camera-mode:
// lib/scan/web/scannerPage.generated.ts. Chạy: npm run build:scanner (build-wasm.ps1 tự gọi sau khi build engine).
// Chưa build engine thì trang vẫn được sinh, nhưng báo "engine: ok=false" để app dùng đường VisionCamera + JNI.
// Dựa trên doclayout/Scan/App/scripts/build-web.mjs.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(app, p), 'utf8');

/** Chuỗi JS an toàn khi nằm trong thẻ <script>. */
const jsString = (s) => JSON.stringify(s).replace(/<\//g, '<\\/');

function inlineScript(name) {
  const src = read(name);
  if (/<\/script/i.test(src)) throw new Error(`${name} chứa "</script" — không nhúng inline được`);
  return src;
}

const enginePath = join(app, 'modules/docscan/wasm/build/docdetect.js');
const engine = existsSync(enginePath) ? readFileSync(enginePath, 'utf8') : null;

const fill = {
  '/*@ENGINE@*/': engine ? jsString(engine) : 'null',
  '/*@WORKER@*/': jsString(read('web/scanner/worker.js')),
  '/*@PAGE@*/': inlineScript('web/scanner/page.js'),
};
const template = read('web/scanner/index.html');
if (/[^\x00-\x7f]/.test(template)) throw new Error('index.html chỉ được chứa ASCII');
let html = template;
for (const [key, value] of Object.entries(fill)) {
  if (!html.includes(key)) throw new Error(`index.html thiếu ${key}`);
  html = html.replace(key, () => value);
}
// Chỉ để lại ASCII: Hermes lưu cả chuỗi dạng UTF-16 nếu có một ký tự ngoài ASCII (gấp đôi dung lượng bundle).
// Ký tự tiếng Việt chỉ nằm trong chuỗi/comment của script nên \uXXXX giữ nguyên nghĩa.
html = html.replace(/[^\x00-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

const out = join(app, 'lib/scan/web/scannerPage.generated.ts');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  '// File sinh tự động bởi scripts/build-scanner-web.mjs từ web/scanner/ và modules/docscan/wasm/build — không sửa tay.\n' +
    `export const ENGINE_BUILT = ${engine ? 'true' : 'false'};\n` +
    `export const SCANNER_HTML = ${JSON.stringify(html)};\n`,
);
console.log(`Wrote ${out} (${(html.length / 1024).toFixed(0)} KB, engine: ${engine ? 'có' : 'CHƯA BUILD'})`);
