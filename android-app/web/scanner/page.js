/**
 * Camera-mode chạy trong WebView: camera (getUserMedia) + docdetect_v3 (WebAssembly) trong Web Worker.
 * Dựa trên doclayout/Scan/App/web/page.js, nhưng trang chỉ làm phần "mắt": lấy khung, detect, chụp. Tracker, đánh giá
 * chất lượng, giọng nói và tự chụp vẫn chạy phía app (lib/scan/*) để dùng chung với đường VisionCamera + JNI.
 *
 * Mỗi khung hình (requestAnimationFrame): có khung camera mới, Worker rảnh và đã qua `intervalMs` -> thu nhỏ cả khung
 * (cạnh dài `detectSide`) -> Worker detect -> gửi kết quả về app. Video hiển thị "contain" như preview của VisionCamera
 * nên toạ độ chuẩn hoá trên khung detect trùng với cách app vẽ khung (PageOverlay).
 *
 * app -> trang: window.__rn({ type: 'config', intervalMs?, detectSide?, cameraHeight? } | { type: 'capture', id }
 *               | { type: 'resume' } | { type: 'torch', on } | { type: 'focus', x, y })   (x, y chuẩn hoá 0..1)
 * trang -> app: { type: 'engine', ok, version?, message? } | { type: 'camera', width, height } | { type: 'cameraStopped' }
 *               { type: 'detect', w, h, result, brightness } | { type: 'detectError', message }
 *               { type: 'captured', id, data, width, height } (data: JPEG base64) | { type: 'captureError', id, message }
 *               { type: 'torch', on, ok, message? } | { type: 'error', message }
 */
/* global ENGINE_SRC, WORKER_SRC */
(function () {
  var JPEG_QUALITY = 0.95;

  var video = document.getElementById('video');
  var small = document.createElement('canvas');
  var sctx = small.getContext('2d', { willReadFrequently: true });
  var big = document.createElement('canvas');
  var bctx = big.getContext('2d');

  var detectSide = 256;
  var intervalMs = 40;
  var cameraHeight = 2160; // xin 4K để ảnh chụp đủ nét cho OCR; máy không hỗ trợ thì trình duyệt chọn mức gần nhất
  var worker = null;
  var engineReady = false;
  var busy = false;
  var paused = false;
  var capturing = false;
  var newFrame = true; // có khung camera mới chưa detect (requestVideoFrameCallback; không có thì luôn true)
  var frameCallbackOn = false;
  var lastSentAt = 0;
  var nextId = 1;

  function send(msg) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  }

  function errText(e) {
    return (e && e.name ? e.name + ': ' : '') + (e && e.message ? e.message : String(e));
  }

  // ---------- Worker / engine ----------

  function startWorker() {
    if (!ENGINE_SRC) {
      send({ type: 'engine', ok: false, message: 'Chưa build engine WebAssembly (modules/docscan/wasm/build-wasm.ps1).' });
      return;
    }
    try {
      var url = URL.createObjectURL(new Blob([ENGINE_SRC, '\n', WORKER_SRC], { type: 'text/javascript' }));
      worker = new Worker(url);
    } catch (e) {
      send({ type: 'engine', ok: false, message: 'Không tạo được Worker: ' + errText(e) });
      return;
    }
    worker.onmessage = onWorkerMessage;
    worker.onerror = function (e) {
      engineReady = false;
      send({ type: 'engine', ok: false, message: 'Worker lỗi: ' + (e.message || 'không rõ') });
    };
  }

  function onWorkerMessage(e) {
    var m = e.data;
    if (m.type === 'ready') {
      engineReady = true;
      send({ type: 'engine', ok: true, version: m.version });
    } else if (m.type === 'fatal') {
      engineReady = false;
      send({ type: 'engine', ok: false, message: m.message });
    } else if (m.type === 'detect') {
      busy = false;
      if (paused) return;
      if (m.error) send({ type: 'detectError', message: m.error });
      else send({ type: 'detect', w: m.w, h: m.h, result: m.result, brightness: m.brightness });
    }
  }

  // ---------- Vòng detect ----------

  function startDetect(now) {
    var vw = video.videoWidth;
    var vh = video.videoHeight;
    if (!vw || !vh || video.readyState < 2) return;
    var k = Math.min(1, detectSide / Math.max(vw, vh));
    var w = Math.max(8, Math.round(vw * k));
    var h = Math.max(8, Math.round(vh * k));
    if (small.width !== w) small.width = w;
    if (small.height !== h) small.height = h;
    sctx.drawImage(video, 0, 0, vw, vh, 0, 0, w, h);
    var img = sctx.getImageData(0, 0, w, h);
    busy = true;
    lastSentAt = now;
    if (video.requestVideoFrameCallback) newFrame = false;
    worker.postMessage({ type: 'detect', id: nextId++, w: w, h: h, buffer: img.data.buffer }, [img.data.buffer]);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (paused || !engineReady || busy || !newFrame) return;
    if (now - lastSentAt < intervalMs) return;
    try {
      startDetect(now);
    } catch (e) {
      busy = false;
      send({ type: 'detectError', message: errText(e) });
    }
  }

  // ---------- Chụp ----------

  function capture(id) {
    if (capturing) return send({ type: 'captureError', id: id, message: 'Đang chụp ảnh trước.' });
    var vw = video.videoWidth;
    var vh = video.videoHeight;
    if (!vw || !vh) return send({ type: 'captureError', id: id, message: 'Camera chưa sẵn sàng.' });
    capturing = true;
    paused = true;
    try {
      big.width = vw;
      big.height = vh;
      bctx.drawImage(video, 0, 0, vw, vh);
      video.pause();
      var url = big.toDataURL('image/jpeg', JPEG_QUALITY);
      big.width = big.height = 1; // trả bộ nhớ canvas
      capturing = false;
      send({ type: 'captured', id: id, data: url.slice(url.indexOf(',') + 1), width: vw, height: vh });
    } catch (e) {
      capturing = false;
      send({ type: 'captureError', id: id, message: errText(e) });
    }
  }

  function resume() {
    if (capturing) return;
    paused = false;
    busy = false;
    var p = video.play();
    if (p && p.catch) p.catch(function () {});
    if (!liveTrack()) startCamera();
  }

  // ---------- Đèn & lấy nét (Image Capture constraints; máy/WebView không hỗ trợ thì báo lại) ----------

  function capabilities(track) {
    try {
      return track.getCapabilities ? track.getCapabilities() : {};
    } catch (e) {
      return {};
    }
  }

  function setTorch(on) {
    var track = liveTrack();
    if (!track) return send({ type: 'torch', on: on, ok: false, message: 'Camera chưa chạy.' });
    if (!capabilities(track).torch) return send({ type: 'torch', on: on, ok: false, message: 'torch không được hỗ trợ' });
    track
      .applyConstraints({ advanced: [{ torch: !!on }] })
      .then(function () {
        send({ type: 'torch', on: on, ok: true });
      })
      .catch(function (e) {
        send({ type: 'torch', on: on, ok: false, message: 'torch: ' + errText(e) });
      });
  }

  function focus(x, y) {
    var track = liveTrack();
    if (!track) return;
    var caps = capabilities(track);
    var c = {};
    if (caps.focusMode && caps.focusMode.indexOf('single-shot') >= 0) c.focusMode = 'single-shot';
    if (typeof x === 'number' && typeof y === 'number') c.pointsOfInterest = [{ x: x, y: y }];
    track.applyConstraints({ advanced: [c] }).catch(function () {
      // Lấy nét theo điểm không được hỗ trợ: camera vẫn tự lấy nét liên tục.
    });
  }

  // ---------- Camera ----------

  function liveTrack() {
    var s = video.srcObject;
    var t = s && s.getVideoTracks()[0];
    return t && t.readyState === 'live' ? t : null;
  }

  function stopCamera() {
    var s = video.srcObject;
    if (s) s.getTracks().forEach(function (t) { t.stop(); });
    video.srcObject = null;
  }

  function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      send({ type: 'error', message: 'WebView không hỗ trợ getUserMedia.' });
      return;
    }
    navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: Math.round((cameraHeight * 16) / 9) },
          height: { ideal: cameraHeight },
        },
      })
      .then(function (stream) {
        video.srcObject = stream;
        var track = stream.getVideoTracks()[0];
        if (track) {
          track.onended = function () {
            send({ type: 'cameraStopped' });
          };
          var caps = capabilities(track);
          if (caps.focusMode && caps.focusMode.indexOf('continuous') >= 0) {
            track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function () {});
          }
        }
        if (video.requestVideoFrameCallback && !frameCallbackOn) {
          frameCallbackOn = true; // gắn với thẻ video, chỉ đăng ký một lần dù camera mở lại
          var onVideoFrame = function () {
            newFrame = true;
            video.requestVideoFrameCallback(onVideoFrame);
          };
          video.requestVideoFrameCallback(onVideoFrame);
        }
        video.onloadedmetadata = function () {
          var p = video.play();
          if (p && p.catch) p.catch(function (e) { send({ type: 'error', message: 'play: ' + errText(e) }); });
          send({ type: 'camera', width: video.videoWidth, height: video.videoHeight });
        };
      })
      .catch(function (e) {
        send({ type: 'error', message: errText(e) });
      });
  }

  function configure(msg) {
    if (typeof msg.intervalMs === 'number' && msg.intervalMs >= 0) intervalMs = msg.intervalMs;
    if (typeof msg.detectSide === 'number' && msg.detectSide >= 64) detectSide = msg.detectSide;
    if ((msg.cameraHeight === 1080 || msg.cameraHeight === 2160) && msg.cameraHeight !== cameraHeight) {
      cameraHeight = msg.cameraHeight;
      if (video.srcObject) {
        stopCamera();
        if (!capturing) startCamera();
      }
    }
  }

  // App quay lại từ nền: camera có thể đã bị hệ điều hành tắt.
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && !paused && !liveTrack()) startCamera();
  });

  window.__rn = function (msg) {
    if (!msg) return;
    if (msg.type === 'config') configure(msg);
    else if (msg.type === 'capture') capture(msg.id);
    else if (msg.type === 'resume') resume();
    else if (msg.type === 'torch') setTorch(!!msg.on);
    else if (msg.type === 'focus') focus(msg.x, msg.y);
  };

  startWorker();
  startCamera();
  requestAnimationFrame(frame);
})();
