/**
 * Web Worker chạy docdetect_v3 (WebAssembly, modules/docscan/wasm). Mã engine (createDocDetect) được ghép phía trước
 * file này khi build (scripts/build-scanner-web.mjs). Dựa trên doclayout/Scan/App/web/worker.js (chỉ phần detect).
 *
 * Nhận:  { type: 'detect', id, w, h, buffer }   buffer: RGBA của khung đã thu nhỏ
 * Gửi:   { type: 'ready', version } | { type: 'fatal', message }
 *        { type: 'detect', id, w, h, result, brightness } | { type: 'detect', id, error }
 */
/* global createDocDetect */
var mod = null;
var loading = null;
var outPtr = 0;
var bufPtr = 0;
var bufSize = 0;
var RESULT_SIZE = 17;

function load() {
  if (!loading) {
    loading = createDocDetect().then(function (m) {
      if (m._scan_result_size() !== RESULT_SIZE) throw new Error('scan_result_size không khớp (build lại wasm)');
      mod = m;
      outPtr = m._malloc(RESULT_SIZE * 4);
      bufPtr = 0;
      bufSize = 0;
    });
    loading.catch(function () {
      loading = null;
    });
  }
  return loading;
}

function reset() {
  // Lỗi bên trong wasm (vd. abort) làm module hỏng: bỏ đi, lần sau nạp lại.
  mod = null;
  loading = null;
}

function upload(bytes) {
  if (bytes.length > bufSize) {
    if (bufPtr) mod._free(bufPtr);
    bufPtr = mod._malloc(bytes.length);
    bufSize = bytes.length;
  }
  mod.HEAPU8.set(bytes, bufPtr);
  return bufPtr;
}

function detect(bytes, w, h) {
  var p = upload(bytes);
  var status = mod._scan_detect(p, w, h, outPtr);
  if (status !== 0) throw new Error('dd3_detect trả mã lỗi ' + status);
  var o = mod.HEAPF32.subarray(outPtr >> 2, (outPtr >> 2) + RESULT_SIZE);
  return {
    found: o[0] === 1,
    reason: o[1],
    confidence: o[2],
    corners: Array.prototype.slice.call(o, 3, 11),
    area: o[11],
    sharpness: o[12],
    ms: o[13],
    score: o[14],
    method: o[15],
    candidates: o[16],
  };
}

/**
 * Độ sáng trung bình (0..255) trong hình chữ nhật bao 4 góc, thu vào 5% mỗi phía để không tính nền; không có trang
 * thì đo cả khung. Cùng công thức với pageBrightness (lib/scan/frame.ts) của đường JNI.
 */
function brightness(rgba, w, h, q) {
  var x0 = 0;
  var y0 = 0;
  var x1 = w;
  var y1 = h;
  if (q) {
    var xs = [q[0] * w, q[2] * w, q[4] * w, q[6] * w];
    var ys = [q[1] * h, q[3] * h, q[5] * h, q[7] * h];
    var minX = Math.min.apply(null, xs);
    var maxX = Math.max.apply(null, xs);
    var minY = Math.min.apply(null, ys);
    var maxY = Math.max.apply(null, ys);
    var padX = (maxX - minX) * 0.05;
    var padY = (maxY - minY) * 0.05;
    x0 = Math.max(0, Math.floor(minX + padX));
    y0 = Math.max(0, Math.floor(minY + padY));
    x1 = Math.min(w, Math.ceil(maxX - padX));
    y1 = Math.min(h, Math.ceil(maxY - padY));
    if (x1 <= x0 || y1 <= y0) {
      x0 = 0;
      y0 = 0;
      x1 = w;
      y1 = h;
    }
  }
  var sum = 0;
  var count = 0;
  for (var yy = y0; yy < y1; yy++) {
    for (var xx = x0; xx < x1; xx++) {
      var o = (yy * w + xx) * 4;
      sum += 0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2];
      count++;
    }
  }
  return count === 0 ? 0 : sum / count;
}

self.onmessage = function (e) {
  var msg = e.data;
  if (msg.type !== 'detect') return;
  load()
    .then(function () {
      var bytes = new Uint8Array(msg.buffer);
      var r = detect(bytes, msg.w, msg.h);
      self.postMessage({
        type: 'detect',
        id: msg.id,
        w: msg.w,
        h: msg.h,
        result: r,
        brightness: brightness(bytes, msg.w, msg.h, r.found ? r.corners : null),
      });
    })
    .catch(function (err) {
      reset();
      self.postMessage({ type: 'detect', id: msg.id, error: String((err && err.message) || err) });
    });
};

load().then(
  function () {
    self.postMessage({ type: 'ready', version: mod.UTF8ToString(mod._scan_version()) });
  },
  function (err) {
    self.postMessage({ type: 'fatal', message: String((err && err.message) || err) });
  },
);
