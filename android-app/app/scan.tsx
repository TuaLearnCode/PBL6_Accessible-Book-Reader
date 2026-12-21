import { File, Paths } from 'expo-file-system';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, useFrameOutput, usePhotoOutput, type CameraRef } from 'react-native-vision-camera';
import { scheduleOnRN } from 'react-native-worklets';
import MetricsPanel, { type DisplayMetrics } from '../components/MetricsPanel';
import PageOverlay from '../components/PageOverlay';
import WasmCameraView, { type WasmCameraHandle, type WasmFrame } from '../components/WasmCameraView';
import { useAuth } from '../contexts/AuthContext';
import { useCameraSession } from '../hooks/useCameraSession';
import { DocScan, isDocScanAvailable } from '../modules/docscan';
import { preparePageImage } from '../lib/camera/pipeline';
import { takePhoto } from '../lib/pickers';
import { createAutoCapture } from '../lib/scan/autoCapture';
import { downsampleRgba, pageBrightness } from '../lib/scan/frame';
import { computeGeometry, evaluateQuality } from '../lib/scan/quality';
import { createStabilizer } from '../lib/scan/stabilizer';
import { createTracker, currentTracked, stepTracker, updateTracker, type Corners } from '../lib/scan/tracker';
import { speakNow, stopSpeaking, vietnameseSpeaker } from '../lib/scan/speech';
import { THRESHOLDS } from '../lib/scan/thresholds';
import type { FrameMetrics, QualityResult, Quad } from '../lib/scan/types';
import { createVoiceGuide, messageFor } from '../lib/scan/voiceGuide';
import { ENGINE_BUILT } from '../lib/scan/web/scannerPage.generated';

/**
 * Nguồn detect khung của camera-mode:
 *  - 'wasm'  : camera + docdetect_v3 (Emscripten -> WebAssembly) trong WebView (WasmCameraView). Mặc định.
 *  - 'native': VisionCamera + docdetect_v3 qua JNI (DocScan.detectRgba). Dự phòng khi engine wasm/camera WebView lỗi.
 */
type DetectEngine = 'wasm' | 'native';

/** Một lần detect, đã quy về dạng chung cho cả hai nguồn. */
type Detection = {
  corners: Corners | null;
  /** docdetect_v3 báo ảnh quá phẳng/tối (reason = low_contrast). */
  blocked: boolean;
  sharpness: number;
  /** Cỡ khung detect (đã xoay thẳng đứng). */
  width: number;
  height: number;
  /** Đo độ sáng vùng trang theo khung đang theo dõi. */
  brightness: (quad: Quad | null) => number;
};

const DD3_REASON_LOW_CONTRAST = 2;

type Display = DisplayMetrics & { quad: Quad | null; aspect: number };
const EMPTY_DISPLAY: Display = { quad: null, geometry: null, brightness: 0, sharpness: 0, fps: 0, aspect: 9 / 16 };

const READY_MESSAGE = 'Hệ thống đã sẵn sàng. Hãy hướng camera vào trang sách.';
const NO_PERMISSION_MESSAGE =
  'Ứng dụng chưa có quyền dùng camera. Hãy bấm nút Cấp quyền camera, hoặc nút Chụp bằng camera hệ thống.';
const CAPTURED_MESSAGE = 'Đã chụp ảnh xong. Đang xử lý ảnh, vui lòng chờ.';

/** 8 số [x0,y0,...,x3,y3] (Tracker) -> 4 góc TL, TR, BR, BL. */
function toQuad(c: Corners): Quad {
  return [{ x: c[0], y: c[1] }, { x: c[2], y: c[3] }, { x: c[4], y: c[5] }, { x: c[6], y: c[7] }];
}

/** Quy đổi điểm chuẩn hoá trên khung phân tích sang toạ độ view (preview "contain" có thể có viền). */
function toViewPoint(p: { x: number; y: number }, aspect: number, view: { width: number; height: number }) {
  const viewAspect = view.width / view.height;
  const shownWidth = viewAspect > aspect ? view.height * aspect : view.width;
  const shownHeight = viewAspect > aspect ? view.height : view.width / aspect;
  return {
    x: (view.width - shownWidth) / 2 + p.x * shownWidth,
    y: (view.height - shownHeight) / 2 + p.y * shownHeight,
  };
}

/** Ngược của toViewPoint: điểm trên view -> điểm chuẩn hoá trên khung camera (kẹp vào 0..1). */
function toFramePoint(p: { x: number; y: number }, aspect: number, view: { width: number; height: number }) {
  const viewAspect = view.width / view.height;
  const shownWidth = viewAspect > aspect ? view.height * aspect : view.width;
  const shownHeight = viewAspect > aspect ? view.height : view.width / aspect;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return {
    x: clamp((p.x - (view.width - shownWidth) / 2) / shownWidth),
    y: clamp((p.y - (view.height - shownHeight) / 2) / shownHeight),
  };
}

/** Ghi JPEG base64 (ảnh chụp từ WebView) ra file cache, trả file:// URI. */
async function writeJpegToCache(base64: string): Promise<string> {
  const file = new File(Paths.cache, `chup-${Date.now()}.jpg`);
  await file.write(base64, { encoding: 'base64' });
  return file.uri;
}

export default function ScanScreen() {
  const { session, loading } = useAuth();
  const { hasPermission, canRequestPermission, requestPermission, isActive } = useCameraSession();
  const photoOutput = usePhotoOutput();
  const lastRun = useSharedValue(0);
  const [quality, setQuality] = useState<QualityResult>({ state: 'NO_PAGE' });
  const [progress, setProgress] = useState(0);
  const [display, setDisplay] = useState<Display>(EMPTY_DISPLAY);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [moduleError, setModuleError] = useState<string | null>(null);
  const [torch, setTorch] = useState(false);
  /** Camera đã chạy (onStarted): chỉ khi đó mới đặt đèn, đặt sớm CameraX báo "Camera is not active". */
  const [cameraRunning, setCameraRunning] = useState(false);
  /** Chưa build engine wasm thì dùng thẳng đường JNI. */
  const [engine, setEngine] = useState<DetectEngine>(ENGINE_BUILT ? 'wasm' : 'native');
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const cameraRef = useRef<CameraRef>(null);
  const wasmRef = useRef<WasmCameraHandle>(null);
  const viewSize = useRef({ width: 0, height: 0 });
  /** Trang và tỷ lệ khung gần nhất, để lấy nét vào giữa trang. */
  const lastFrame = useRef<{ quad: Quad | null; aspect: number }>({ quad: null, aspect: 9 / 16 });
  const lastState = useRef<QualityResult['state']>('NO_PAGE');
  const announcedReady = useRef(false);

  const autoCapture = useRef(createAutoCapture()).current;
  /** Tracker của doclayout/Scan: lọc khung qua các lần detect, báo "đứng yên" (điều kiện tự chụp). */
  const tracker = useRef(createTracker());
  const lastAnalysisAt = useRef(0);
  /** Khung Tracker + tỉ lệ khung phân tích lúc gần nhất, gửi kèm khi chụp. */
  const captureHint = useRef<{ corners: Corners; aspect: number } | null>(null);
  const voice = useMemo(() => createVoiceGuide(vietnameseSpeaker), []);
  const capturing = useRef(false);
  const stabilizer = useRef(createStabilizer()).current;
  const lastUiUpdate = useRef(0);
  const fpsWindow = useRef({ start: 0, frames: 0, fps: 0 });

  /** Lấy nét: ưu tiên giữa trang đang thấy, không có trang thì tại điểm chạm (hoặc giữa màn hình). */
  const focusCamera = useCallback(async (tap?: { x: number; y: number }, announce = true) => {
    const view = viewSize.current;
    if (view.width === 0) return;
    const { quad, aspect } = lastFrame.current;
    // Điểm lấy nét chuẩn hoá trên khung camera.
    const center = quad
      ? { x: (quad[0].x + quad[1].x + quad[2].x + quad[3].x) / 4, y: (quad[0].y + quad[1].y + quad[2].y + quad[3].y) / 4 }
      : tap
        ? toFramePoint(tap, aspect, view)
        : { x: 0.5, y: 0.5 };
    if (engineRef.current === 'wasm') {
      if (!wasmRef.current) return;
      if (announce) speakNow('Đang lấy nét');
      wasmRef.current.focus(center);
      return;
    }
    const camera = cameraRef.current;
    if (!camera) return;
    if (announce) speakNow('Đang lấy nét');
    try {
      await camera.focusTo(toViewPoint(center, aspect, view));
    } catch (e) {
      console.warn('[scan] Không lấy nét được:', e);
    }
  }, []);

  const capture = useCallback(async () => {
    if (capturing.current) return;
    capturing.current = true;
    autoCapture.lock();
    setProcessing(true);
    setError(null);
    speakNow('Đang chụp. Vui lòng giữ yên');
    const fromWasm = engineRef.current === 'wasm';
    try {
      // Khung Tracker ngay lúc bấm chụp: nếu detect lại trên ảnh chụp lệch nhiều thì tin khung này hơn.
      const hint = captureHint.current;
      let photoUri: string;
      if (fromWasm) {
        // Camera WebView: lấy nguyên khung video (cùng tỉ lệ với khung detect nên khung Tracker vẫn khớp).
        if (!wasmRef.current) throw new Error('Camera chưa sẵn sàng');
        const shot = await wasmRef.current.capture();
        photoUri = await writeJpegToCache(shot.data);
      } else {
        const file = await photoOutput.capturePhotoToFile({}, {});
        photoUri = file.filePath.startsWith('file://') ? file.filePath : `file://${file.filePath}`;
      }
      speakNow(CAPTURED_MESSAGE);
      // Detect lại + nắn phẳng + dựng thẳng + bản "Rõ chữ" ngay trên máy (dây chuyền của doclayout/Scan).
      const result = await preparePageImage(photoUri, hint);
      // Màn kế tiếp tự nhận dạng (autoProcess) rồi hỏi người dùng có bắt đầu đọc không.
      router.replace({
        pathname: '/source-preview',
        params: {
          uri: result.uri,
          previewUri: result.enhancedUri ?? '',
          name: `trang-${Date.now()}.jpg`,
          mimeType: 'image/jpeg',
          size: '',
          sourceType: 'camera',
          prepared: '1',
          autoProcess: '1',
        },
      });
    } catch (e) {
      const raw = e instanceof Error ? e.message : '';
      console.warn('[scan] Lỗi chụp ảnh:', raw);
      // Hiển thị tối đa một đoạn ngắn; chỉ đọc to một câu cố định, không đọc nguyên thông báo lỗi thô.
      setError(raw ? `Không thể chụp ảnh: ${raw.slice(0, 200)}` : 'Không thể chụp ảnh. Vui lòng thử lại.');
      speakNow('Không thể chụp ảnh. Vui lòng thử lại');
      // WebView giữ khung hình đứng yên sau khi chụp: chạy lại camera + detect.
      if (fromWasm) wasmRef.current?.resume();
    } finally {
      setProcessing(false);
      capturing.current = false;
      autoCapture.finish();
    }
  }, [autoCapture, photoOutput]);

  /** Báo lỗi nhận diện lên màn hình (không nuốt lỗi); người dùng vẫn có nút chụp thủ công. */
  const reportAnalysisError = useCallback((message: string) => {
    console.warn('[scan] Lỗi phân tích khung hình:', message);
    setAnalysisError((prev) => (prev === message ? prev : message));
  }, []);

  /**
   * Phần chung của hai nguồn detect (wasm / JNI): Tracker lọc khung qua các lần detect, đánh giá chất lượng, giọng nói,
   * tự chụp và cập nhật UI.
   */
  const processDetection = useCallback(
    (detection: Detection) => {
      if (capturing.current) return;
      try {
        const now = Date.now();
        const { width, height } = detection;
        const aspect = width / height;
        updateTracker(tracker.current, detection.corners, now);
        const dt = lastAnalysisAt.current ? Math.min(100, now - lastAnalysisAt.current) : 16;
        lastAnalysisAt.current = now;
        const tracked = stepTracker(tracker.current, now, dt);
        const current = currentTracked(tracker.current, now);
        captureHint.current = current ? { corners: current, aspect } : null;
        const quad = current ? toQuad(current) : null;
        // Độ sáng đo trong vùng trang đã theo dõi.
        const raw: FrameMetrics = {
          quad,
          brightness: detection.brightness(quad),
          sharpness: detection.sharpness,
          blocked: detection.blocked,
        };
        const metrics = stabilizer.smoothMetrics(raw);
        const result = stabilizer.settle(evaluateQuality(metrics, aspect));
        lastFrame.current = { quad: metrics.quad, aspect };
        // Vừa chuyển sang ảnh mờ: tự lấy nét vào giữa trang một lần (người dùng vẫn có thể chạm màn hình).
        if (result.state === 'BLUR' && lastState.current !== 'BLUR') void focusCamera(undefined, false);
        lastState.current = result.state;
        void voice.update(result);
        // Tự chụp khi đạt mọi điều kiện VÀ Tracker báo đứng yên (như nút chụp chuyển xanh ở doclayout/Scan).
        const shouldCapture = autoCapture.feed(result.state === 'READY' && tracked.steady ? 'READY' : 'NO_PAGE');

        // Đếm FPS xử lý theo cửa sổ 1 giây.
        const window = fpsWindow.current;
        if (window.start === 0) window.start = now;
        window.frames += 1;
        if (now - window.start >= 1000) {
          window.fps = (window.frames * 1000) / (now - window.start);
          window.start = now;
          window.frames = 0;
        }

        // UI chỉ cập nhật ~8 lần/giây dù phân tích nhanh hơn.
        if (now - lastUiUpdate.current >= THRESHOLDS.uiIntervalMs) {
          lastUiUpdate.current = now;
          setQuality(result);
          setProgress(autoCapture.progress());
          setDisplay({
            // Khung vẽ trượt mượt (glide) của Tracker; mờ dần khi mất dấu.
            quad: tracked.quad && tracked.opacity > 0.05 ? toQuad(tracked.quad) : null,
            geometry: metrics.quad ? computeGeometry(metrics.quad, aspect) : null,
            brightness: metrics.brightness,
            sharpness: metrics.sharpness,
            fps: window.fps,
            aspect,
          });
        }
        if (shouldCapture) void capture();
      } catch (e) {
        reportAnalysisError(e instanceof Error ? e.message : String(e));
        return;
      }
      setAnalysisError((prev) => (prev === null ? prev : null));
    },
    [autoCapture, capture, focusCamera, reportAnalysisError, stabilizer, voice],
  );

  /** Đường dự phòng: khung YUV của VisionCamera (đã thu nhỏ thành RGBA) -> docdetect_v3 qua JNI. */
  const handleAnalysis = useCallback(
    (frameBytes: ArrayBufferLike | Uint8Array, width: number, height: number) => {
      if (capturing.current || !isDocScanAvailable) return;
      // Dữ liệu đi qua worklet dưới dạng ArrayBuffer; dựng lại Uint8Array ở luồng JS.
      const data = frameBytes instanceof Uint8Array ? frameBytes : new Uint8Array(frameBytes);
      let detected;
      try {
        detected = DocScan.detectRgba(data, width, height);
      } catch (e) {
        reportAnalysisError(e instanceof Error ? e.message : String(e));
        return;
      }
      processDetection({
        corners: detected.found && detected.corners ? detected.corners.flatMap((p) => [p.x, p.y]) : null,
        blocked: detected.reason === 'low_contrast',
        sharpness: detected.sharpness,
        width,
        height,
        brightness: (quad) => pageBrightness(data, width, height, quad),
      });
    },
    [processDetection, reportAnalysisError],
  );

  /** Đường mặc định: docdetect_v3 (WebAssembly) đã detect trong WebView, chỉ nhận kết quả. */
  const handleWasmFrame = useCallback(
    (frame: WasmFrame) => {
      const d = frame.detection;
      processDetection({
        corners: d.found && d.corners.length === 8 ? d.corners : null,
        blocked: d.reason === DD3_REASON_LOW_CONTRAST,
        sharpness: d.sharpness,
        width: frame.width,
        height: frame.height,
        // Worker đo trong vùng trang vừa detect (không phải khung Tracker) để khỏi gửi điểm ảnh qua cầu nối.
        brightness: () => frame.brightness,
      });
    },
    [processDetection],
  );

  /** Engine wasm / camera WebView không chạy được: chuyển sang VisionCamera + JNI. */
  const fallbackToNative = useCallback((reason: string) => {
    if (engineRef.current === 'native') return;
    console.warn('[scan] Chuyển sang detect qua JNI:', reason);
    engineRef.current = 'native';
    setEngine('native');
    setCameraRunning(false);
    stabilizer.reset();
    tracker.current = createTracker();
    lastAnalysisAt.current = 0;
    captureHint.current = null;
  }, [stabilizer]);

  const onWasmEngine = useCallback(
    (ok: boolean, info?: string) => {
      if (ok) console.log('[scan] docdetect_v3 wasm', info ?? '');
      else fallbackToNative(`engine wasm: ${info ?? 'không rõ'}`);
    },
    [fallbackToNative],
  );

  const onWasmError = useCallback(
    (message: string) => fallbackToNative(`camera WebView: ${message}`),
    [fallbackToNative],
  );

  const frameOutput = useFrameOutput({
    pixelFormat: 'yuv',
    onFrame: useCallback(
      (frame) => {
        'worklet';
        try {
          const now = Date.now();
          if (now - lastRun.value < THRESHOLDS.analysisIntervalMs) return;
          lastRun.value = now;
          const planes = frame.getPlanes();
          // pixelStride = bytesPerRow / width (FramePlane.width = rowStride / pixelStride trên Android).
          const toPlane = (i: number) => {
            const p = planes[i];
            return {
              data: new Uint8Array(p.getPixelBuffer()),
              rowStride: p.bytesPerRow,
              pixelStride: Math.max(1, Math.round(p.bytesPerRow / Math.max(1, p.width))),
            };
          };
          const hasColor = planes.length >= 3;
          const { data, width, height } = downsampleRgba(
            toPlane(0),
            hasColor ? toPlane(1) : null,
            hasColor ? toPlane(2) : null,
            frame.width,
            frame.height,
            frame.orientation,
            THRESHOLDS.analysisLongSide,
          );
          scheduleOnRN(handleAnalysis, data.buffer, width, height);
        } finally {
          frame.dispose();
        }
      },
      [handleAnalysis, lastRun],
    ),
  });

  useEffect(() => {
    if (!isDocScanAvailable) {
      setModuleError('Bản cài đặt này thiếu module xử lý ảnh trên máy (DocScan). Hãy cài bản build mới của ứng dụng.');
      return;
    }
    try {
      console.log('[scan]', DocScan.version());
    } catch (e) {
      setModuleError(`Không nạp được docdetect_v3: ${e instanceof Error ? e.message : String(e)}`);
      return;
    }
    // Nạp sẵn model OCR trong lúc người dùng căn trang, để bước nhận dạng sau khi chụp nhanh hơn.
    DocScan.warmUp().catch((e) => console.warn('[scan] Không nạp sẵn được model OCR:', e));
  }, []);

  useEffect(() => {
    if (!isActive) {
      setCameraRunning(false);
      stopSpeaking();
      voice.reset();
      stabilizer.reset();
      tracker.current = createTracker();
      lastAnalysisAt.current = 0;
      captureHint.current = null;
      announcedReady.current = false;
      lastState.current = 'NO_PAGE';
    }
    return () => stopSpeaking();
  }, [isActive, stabilizer, voice]);

  // Chưa có quyền camera: đọc hướng dẫn cho người dùng không nhìn màn hình.
  useEffect(() => {
    if (!loading && session && !hasPermission) speakNow(NO_PERMISSION_MESSAGE);
  }, [hasPermission, loading, session]);

  /** Camera bắt đầu chạy: báo sẵn sàng một lần cho mỗi lượt mở. */
  const onCameraStarted = useCallback(() => {
    setCameraRunning(true);
    if (announcedReady.current) return;
    announcedReady.current = true;
    speakNow(READY_MESSAGE);
  }, []);

  const onCameraStopped = useCallback(() => setCameraRunning(false), []);

  const toggleTorch = useCallback(() => {
    setTorch((on) => !on);
  }, []);

  // Báo trạng thái đèn sau khi đổi (không đọc trong hàm cập nhật state).
  const torchMounted = useRef(false);
  useEffect(() => {
    if (!torchMounted.current) {
      torchMounted.current = true;
      return;
    }
    speakNow(torch ? 'Đã bật đèn' : 'Đã tắt đèn');
  }, [torch]);

  // Camera WebView: đặt đèn khi camera đã chạy (VisionCamera đặt qua prop torchMode).
  useEffect(() => {
    if (engine === 'wasm' && cameraRunning) wasmRef.current?.setTorch(torch);
  }, [cameraRunning, engine, torch]);

  const onWasmTorch = useCallback((on: boolean, ok: boolean, message?: string) => {
    if (ok || !on) return;
    console.warn('[scan] Không bật được đèn (WebView):', message);
    setTorch(false);
    speakNow('Điện thoại này không bật được đèn. Hãy tới chỗ sáng hơn');
  }, []);

  const onCameraError = useCallback((e: Error) => {
    // Lệnh đèn tới khi camera vừa tắt/chưa chạy xong: vô hại, đèn được đặt lại khi camera chạy (onStarted).
    if (/not active/i.test(e.message)) return;
    console.warn('[scan] Lỗi camera:', e.message);
    if (/torch/i.test(e.message)) {
      setTorch(false);
      speakNow('Điện thoại này không bật được đèn. Hãy tới chỗ sáng hơn');
    }
  }, []);

  if (loading) {
    return <SafeAreaView style={[styles.screen, styles.center]}><ActivityIndicator size="large" color="#ffffff" /></SafeAreaView>;
  }
  if (!session) return <Redirect href="/" />;

  async function fallbackToSystemCamera() {
    const result = await takePhoto();
    if (result.status === 'error') {
      setError(result.message);
    } else if (result.status === 'picked') {
      const { source } = result;
      router.replace({
        pathname: '/source-preview',
        params: {
          uri: source.uri,
          name: source.name,
          mimeType: source.mimeType,
          size: source.size == null ? '' : String(source.size),
          sourceType: source.sourceType,
          autoProcess: '1',
        },
      });
    }
  }

  if (!hasPermission) {
    return (
      <SafeAreaView style={[styles.screen, styles.center, styles.padded]}>
        <Text accessibilityRole="header" style={styles.title}>Cần quyền camera</Text>
        <Text style={styles.body}>Ứng dụng cần camera để tự nhận biết trang giấy và hướng dẫn bạn chụp.</Text>
        {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}
        <ActionButton
          label={canRequestPermission ? 'Cấp quyền camera' : 'Mở cài đặt để cấp quyền'}
          onPress={() => (canRequestPermission ? void requestPermission() : void Linking.openSettings())}
        />
        <ActionButton label="Chụp bằng camera hệ thống" secondary onPress={() => void fallbackToSystemCamera()} />
        <ActionButton label="Quay lại" secondary onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const statusText = processing ? 'Đang xử lý ảnh' : messageFor(quality);

  return (
    <View style={styles.screen}>
      {engine === 'wasm' ? (
        // WebView chỉ tồn tại khi màn hình đang hiển thị: gỡ ra là camera tắt theo.
        isActive && (
          <WasmCameraView
            ref={wasmRef}
            intervalMs={THRESHOLDS.analysisIntervalMs}
            detectSide={THRESHOLDS.analysisLongSide}
            onEngine={onWasmEngine}
            onCameraStarted={onCameraStarted}
            onCameraStopped={onCameraStopped}
            onFrame={handleWasmFrame}
            onDetectError={reportAnalysisError}
            onTorch={onWasmTorch}
            onError={onWasmError}
          />
        )
      ) : (
        <Camera
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          device="back"
          isActive={isActive}
          outputs={[photoOutput, frameOutput]}
          resizeMode="contain"
          torchMode={cameraRunning ? (torch ? 'on' : 'off') : undefined}
          onStarted={onCameraStarted}
          onStopped={onCameraStopped}
          onError={onCameraError}
        />
      )}
      <PageOverlay quad={display.quad} aspect={display.aspect} ready={quality.state === 'READY'} />
      {/* Chạm bất kỳ đâu trên khung camera để lấy nét (vào giữa trang nếu đang thấy trang). */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Khung camera"
        accessibilityHint="Chạm để camera lấy nét vào trang sách"
        onLayout={(e: LayoutChangeEvent) => {
          viewSize.current = { width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height };
        }}
        onPress={(e: GestureResponderEvent) => void focusCamera({ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY })}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        <View accessible accessibilityLiveRegion="polite" accessibilityLabel={statusText} style={styles.banner}>
          <Text style={styles.bannerText}>{statusText}</Text>
          {progress > 0 && !processing && (
            <View style={styles.track}><View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} /></View>
          )}
          <MetricsPanel
            geometry={display.geometry}
            brightness={display.brightness}
            sharpness={display.sharpness}
            fps={display.fps}
          />
        </View>
        {moduleError && (
          <Text accessibilityLiveRegion="assertive" style={styles.error}>{moduleError}</Text>
        )}
        {analysisError && (
          <Text accessibilityLiveRegion="assertive" style={styles.error}>
            Lỗi nhận diện trang: {analysisError}. Bạn vẫn có thể bấm "Chụp ngay".
          </Text>
        )}
        {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}
        <View style={styles.controls}>
          <ActionButton
            label={torch ? 'Tắt đèn' : 'Bật đèn'}
            hint="Bật đèn flash khi ánh sáng yếu"
            secondary
            onPress={toggleTorch}
          />
          <ActionButton label="Quay lại" secondary onPress={() => router.back()} />
          <ActionButton
            label={processing ? 'Đang xử lý…' : 'Chụp ngay'}
            hint="Chụp thủ công nếu tự động chụp chưa hoạt động"
            disabled={processing}
            onPress={() => void capture()}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}

function ActionButton({ label, hint, secondary, disabled, onPress }: {
  label: string;
  hint?: string;
  secondary?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary ? styles.buttonSecondary : styles.buttonPrimary,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonText, secondary && styles.buttonTextSecondary]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0b1620' },
  center: { alignItems: 'center', justifyContent: 'center' },
  padded: { padding: 24 },
  overlay: { flex: 1, justifyContent: 'space-between', padding: 16 },
  title: { color: '#ffffff', fontSize: 27, fontWeight: '700', marginBottom: 12, textAlign: 'center' },
  body: { color: '#e8f1fb', fontSize: 18, lineHeight: 26, marginBottom: 16, textAlign: 'center' },
  banner: { backgroundColor: 'rgba(11,22,32,0.85)', borderRadius: 12, padding: 16 },
  bannerText: { color: '#ffffff', fontSize: 22, fontWeight: '700', lineHeight: 30, textAlign: 'center' },
  track: { backgroundColor: '#405565', borderRadius: 4, height: 8, marginTop: 12, overflow: 'hidden' },
  fill: { backgroundColor: '#5cd68a', height: 8 },
  error: { backgroundColor: '#fdecec', borderRadius: 8, color: '#8b1a1a', fontSize: 16, lineHeight: 22, marginVertical: 12, padding: 12 },
  controls: { gap: 12 },
  button: { alignItems: 'center', borderRadius: 12, justifyContent: 'center', minHeight: 64, paddingHorizontal: 20, width: '100%' },
  buttonPrimary: { backgroundColor: '#175ba6' },
  buttonSecondary: { backgroundColor: '#ffffff', borderColor: '#175ba6', borderWidth: 2 },
  buttonText: { color: '#ffffff', fontSize: 20, fontWeight: '700' },
  buttonTextSecondary: { color: '#17365d' },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.6 },
});
