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
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, CommonResolutions, useFrameOutput, usePhotoOutput, type CameraRef } from 'react-native-vision-camera';
import { scheduleOnRN } from 'react-native-worklets';
import MetricsPanel, { type DisplayMetrics } from '../components/MetricsPanel';
import MicPermissionCard from '../components/MicPermissionCard';
import PageOverlay from '../components/PageOverlay';
import WasmCameraView, { type WasmCameraHandle, type WasmFrame } from '../components/WasmCameraView';
import { useAuth } from '../contexts/AuthContext';
import { useCameraSession } from '../hooks/useCameraSession';
import { useLatest } from '../hooks/useLatest';
import { useVoiceCommand } from '../hooks/useVoiceCommand';
import { DocScan, isDocScanAvailable } from '../modules/docscan';
import type { PreprocessResult } from '../modules/docscan';
import { discardPreparedImage, preparePageImage } from '../lib/camera/pipeline';
import { takePhoto } from '../lib/pickers';
import { checkCapturedPage } from '../lib/scan/captureCheck';
import { pickNextOrAnalyze } from '../lib/scan/commands';
import { downsampleRgba, pageBrightness } from '../lib/scan/frame';
import { computeGeometry } from '../lib/scan/quality';
import { createScanSession, type CaptureHint, type Detection } from '../lib/scan/session';
import { speakNow, stopSpeaking, vietnameseSpeaker } from '../lib/scan/speech';
import { THRESHOLDS } from '../lib/scan/thresholds';
import type { QualityResult, Quad } from '../lib/scan/types';
import { createVoiceGuide, messageFor } from '../lib/scan/voiceGuide';
import { ENGINE_BUILT } from '../lib/scan/web/scannerPage.generated';

/**
 * Nguồn detect khung của camera-mode:
 *  - 'wasm'  : camera + docdetect_v3 (Emscripten -> WebAssembly) trong WebView (WasmCameraView). Mặc định.
 *  - 'native': VisionCamera + docdetect_v3 qua JNI (DocScan.detectRgba). Dự phòng khi engine wasm/camera WebView lỗi.
 */
type DetectEngine = 'wasm' | 'native';

const DD3_REASON_LOW_CONTRAST = 2;

type Display = DisplayMetrics & { quad: Quad | null; aspect: number };
const EMPTY_DISPLAY: Display = { quad: null, geometry: null, brightness: 0, sharpness: 0, fps: 0, aspect: 9 / 16 };

const READY_MESSAGE = 'Hệ thống đã sẵn sàng. Hãy hướng camera vào trang sách.';
const NO_PERMISSION_MESSAGE =
  'Ứng dụng chưa có quyền dùng camera. Hãy bấm nút Cấp quyền camera, hoặc nút Chụp bằng camera hệ thống.';
const CAPTURED_MESSAGE = 'Đã chụp ảnh xong. Đang xử lý ảnh, vui lòng chờ.';
const UNCLEAR_AUTO_MESSAGE = 'Ảnh chưa rõ trang, chụp lại nhé';
const UNCLEAR_MANUAL_MESSAGE = 'Ảnh chưa rõ trang. Bấm nút Chụp lại, hoặc nút Vẫn dùng ảnh này';
const RETAKE_MESSAGE = 'Chụp lại. Hãy hướng camera vào trang sách';
const LEFT_DONE_MESSAGE = 'Đã chụp trang bên trái. Giờ hãy đưa camera sang trang bên phải';
const TURN_PAGE_MESSAGE = 'Hãy lật trang rồi hướng camera vào trang mới';
const ASK_NOT_HEARD = 'Chưa nghe rõ. Hãy nói tiếp hoặc phân tích, hoặc bấm nút ở cuối màn hình';
const ASK_BUTTONS = 'Hãy bấm nút Lật trang tiếp, hoặc nút Bắt đầu phân tích ở cuối màn hình';
/** Mã lỗi của SpeechRecognizer nghĩa là "không nghe thấy gì" (như màn đọc): hỏi lại một lần. */
const NOT_HEARD = new Set(['no-speech', 'speech-timeout', 'nomatch']);

/** Lỗi nạp module DocScan (null = dùng được). Ghi phiên bản engine vào log khi nạp được. */
function docScanError(): string | null {
  if (!isDocScanAvailable) {
    return 'Bản cài đặt này thiếu module xử lý ảnh trên máy (DocScan). Hãy cài bản build mới của ứng dụng.';
  }
  try {
    console.log('[scan]', DocScan.version());
    return null;
  } catch (e) {
    return `Không nạp được docdetect_v3: ${e instanceof Error ? e.message : String(e)}`;
  }
}

function askQuestion(count: number): string {
  return `Đã chụp ${count} trang. Lật trang tiếp, hay bắt đầu phân tích? Hãy nói tiếp hoặc phân tích`;
}

/**
 * Cùng tỷ lệ 16:9 cho khung phân tích và ảnh chụp (đường VisionCamera): khung Tracker gửi kèm khi chụp chỉ dùng được
 * khi hai bên cùng tỷ lệ (PhotoPreprocessor.ASPECT_TOLERANCE). Mặc định của VisionCamera là frame 16:9 / photo 4:3.
 */
const FRAME_RESOLUTION = CommonResolutions.HD_16_9;
const PHOTO_RESOLUTION = CommonResolutions.UHD_16_9;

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
  const photoOutput = usePhotoOutput({ targetResolution: PHOTO_RESOLUTION });
  const lastRun = useSharedValue(0);
  const [quality, setQuality] = useState<QualityResult>({ state: 'NO_PAGE' });
  /** Tiến độ tự chụp 0..1; thanh vẽ bằng reanimated để tăng đều giữa các nhịp cập nhật UI. */
  const progress = useSharedValue(0);
  const [progressVisible, setProgressVisible] = useState(false);
  /** Ảnh chụp tay chưa rõ trang, đang chờ người dùng chọn "Chụp lại" / "Vẫn dùng ảnh này". */
  const [review, setReview] = useState<PreprocessResult | null>(null);
  const reviewRef = useLatest(review);
  /** Đã chuyển các trang sang màn nhận dạng: khi gỡ màn hình không được xoá ảnh của chúng. */
  const handedOff = useRef(false);
  /** Trạng thái lúc chụp ảnh đang xem lại (để biết có phải chụp cả sách mở hai trang không). */
  const reviewState = useRef<QualityResult['state']>('NO_PAGE');
  /** Các trang đã chụp (chụp liên tục), theo thứ tự. */
  const [pages, setPages] = useState<PreprocessResult[]>([]);
  const pagesRef = useRef<PreprocessResult[]>([]);
  /** Đang hỏi "Lật trang tiếp, hay bắt đầu phân tích?". */
  const [asking, setAsking] = useState(false);
  const askingRef = useRef(false);
  const askRetries = useRef(0);
  const [display, setDisplay] = useState<Display>(EMPTY_DISPLAY);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  /** Module xử lý ảnh trên máy (DocScan) thiếu hoặc không nạp được: kiểm tra một lần khi mở màn. */
  const [moduleError] = useState<string | null>(docScanError);
  const [torch, setTorch] = useState(false);
  /** Camera đã chạy (onStarted): chỉ khi đó mới đặt đèn, đặt sớm CameraX báo "Camera is not active". */
  const [cameraRunning, setCameraRunning] = useState(false);
  /** Chưa build engine wasm thì dùng thẳng đường JNI. */
  const [engine, setEngine] = useState<DetectEngine>(ENGINE_BUILT ? 'wasm' : 'native');
  const engineRef = useLatest(engine);
  const cameraRef = useRef<CameraRef>(null);
  const wasmRef = useRef<WasmCameraHandle>(null);
  const viewSize = useRef({ width: 0, height: 0 });
  /** Trang và tỷ lệ khung gần nhất, để lấy nét vào giữa trang. */
  const lastFrame = useRef<{ quad: Quad | null; aspect: number }>({ quad: null, aspect: 9 / 16 });
  const lastState = useRef<QualityResult['state']>('NO_PAGE');
  const announcedReady = useRef(false);

  /** Tracker + đánh giá chất lượng + làm mượt + tự chụp (lib/scan/session.ts, dùng chung với test e2e). */
  const [scan] = useState(() => createScanSession());
  /** Khung Tracker + tỉ lệ khung phân tích lúc gần nhất, gửi kèm khi chụp. */
  const captureHint = useRef<CaptureHint | null>(null);
  const voice = useMemo(() => createVoiceGuide(vietnameseSpeaker), []);
  /** Đang chụp/xử lý hoặc đang xem lại ảnh: bỏ qua khung detect, chặn chụp chồng. */
  const capturing = useRef(false);
  const progressStyle = useAnimatedStyle(() => ({ width: `${Math.round(progress.value * 100)}%` }));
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
  }, [engineRef]);

  /** Mở lại camera WebView (đang đứng hình sau khi chụp) và tìm trang từ đầu. */
  const restartScanning = useCallback(() => {
    scan.reset();
    captureHint.current = null;
    lastState.current = 'NO_PAGE';
    if (engineRef.current === 'wasm') wasmRef.current?.resume();
  }, [engineRef, scan]);

  /** Sang màn nhận dạng với mọi trang đã chụp (màn đó tự nhận dạng rồi hỏi có bắt đầu đọc không). */
  const openPages = useCallback((list: PreprocessResult[]) => {
    if (list.length === 0) return;
    handedOff.current = true;
    router.replace({
      pathname: '/source-preview',
      params: {
        pages: JSON.stringify(list.map((p) => ({ uri: p.uri, previewUri: p.enhancedUri ?? '' }))),
        name: `trang-${Date.now()}.jpg`,
        mimeType: 'image/jpeg',
        size: '',
        sourceType: 'camera',
        prepared: '1',
        autoProcess: '1',
      },
    });
  }, []);

  const setAskingState = useCallback((value: boolean) => {
    askingRef.current = value;
    setAsking(value);
  }, []);

  /** Thêm trang vào danh sách đã chụp (chụp liên tục). */
  const pushPage = useCallback((result: PreprocessResult) => {
    const next = [...pagesRef.current, result];
    pagesRef.current = next;
    setPages(next);
    return next.length;
  }, []);

  const voiceCommand = useVoiceCommand({
    onTranscripts: (alternatives) => {
      if (!askingRef.current) return;
      const answer = pickNextOrAnalyze(alternatives);
      if (answer === 'next') turnPageRef.current();
      else if (answer === 'analyze') analyzeRef.current();
      else retryAskRef.current();
    },
    onNoResult: (code) => {
      if (!askingRef.current || (code !== null && !NOT_HEARD.has(code))) return false;
      retryAskRef.current();
      return true;
    },
  });
  const voiceRef = useLatest(voiceCommand);

  /** Hỏi lật trang tiếp hay phân tích: nghe bằng micro nếu được, luôn có nút. */
  const askNext = useCallback((count: number) => {
    askRetries.current = 0;
    const v = voiceRef.current;
    if (v.isAvailable()) void v.listen(askQuestion(count));
    else speakNow(`${askQuestion(count).replace(/\. Hãy nói tiếp hoặc phân tích$/, '')}. ${ASK_BUTTONS}`);
  }, [voiceRef]);

  /** Không nghe rõ câu trả lời: hỏi lại một lần, sau đó chờ bấm nút. */
  const retryAsk = useCallback(() => {
    if (!askingRef.current) return;
    if (askRetries.current < 1) {
      askRetries.current += 1;
      void voiceRef.current.listen(ASK_NOT_HEARD);
    } else {
      speakNow(ASK_BUTTONS);
    }
  }, [voiceRef]);

  /** "Lật trang tiếp": mở lại camera, tìm trang mới (bỏ chế độ hai trang của trang vừa xong). */
  const turnPage = useCallback(() => {
    if (!askingRef.current) return;
    voiceRef.current.cancel();
    setAskingState(false);
    setError(null);
    capturing.current = false;
    scan.finish();
    scan.resetSpread();
    restartScanning();
    speakNow(TURN_PAGE_MESSAGE);
  }, [restartScanning, scan, setAskingState, voiceRef]);

  /** "Bắt đầu phân tích": nhận dạng mọi trang đã chụp. */
  const analyzeAll = useCallback(() => {
    voiceRef.current.cancel();
    setAskingState(false);
    openPages(pagesRef.current);
  }, [openPages, setAskingState, voiceRef]);

  const turnPageRef = useLatest(turnPage);
  const analyzeRef = useLatest(analyzeAll);
  const retryAskRef = useLatest(retryAsk);

  /**
   * Đã có một trang dùng được: thêm vào danh sách. Sách mở hai trang vừa chụp trang trái thì hướng dẫn sang trang
   * phải luôn (trả false: mở khoá chụp); còn lại hỏi lật trang tiếp hay phân tích (trả true: giữ khoá trong lúc hỏi).
   */
  const addPage = useCallback((result: PreprocessResult, stateAtCapture: QualityResult['state']): boolean => {
    const count = pushPage(result);
    const side = scan.pageCaptured(stateAtCapture === 'SPREAD');
    if (side === 'left') {
      restartScanning();
      speakNow(LEFT_DONE_MESSAGE);
      return false;
    }
    setAskingState(true);
    askNext(count);
    return true;
  }, [askNext, pushPage, restartScanning, scan, setAskingState]);

  /** manual: người dùng bấm "Chụp ngay" (ảnh chưa rõ trang thì hỏi lại); false: tự chụp (chưa rõ thì chụp lại luôn). */
  const capture = useCallback(async (manual: boolean) => {
    if (capturing.current) return;
    capturing.current = true;
    scan.lock();
    setProcessing(true);
    setError(null);
    setProgressVisible(false);
    progress.set(0);
    speakNow('Đang chụp. Vui lòng giữ yên');
    const fromWasm = engineRef.current === 'wasm';
    /** Trạng thái lúc bấm/tự chụp: SPREAD = chụp cả sách mở hai trang trong một ảnh (chỉ khi chụp tay). */
    const stateAtCapture = lastState.current;
    /** Giữ khoá chụp khi chuyển sang xem lại ảnh hoặc đang hỏi lật trang tiếp. */
    let holdLock = false;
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
      // Ảnh gốc (khung camera nguyên cỡ) không dùng nữa: bản đã nắn nằm ở result.uri.
      discardPreparedImage({ uri: photoUri, enhancedUri: null });
      console.log('[scan] Ảnh chụp:', {
        engine: engineRef.current,
        manual,
        cropped: result.cropped,
        confidence: result.confidence,
        usedHint: result.usedHint,
        hintSent: hint !== null,
      });
      if (checkCapturedPage(result) === 'unclear') {
        if (manual) {
          holdLock = true;
          reviewState.current = stateAtCapture;
          setReview(result);
          speakNow(UNCLEAR_MANUAL_MESSAGE);
        } else {
          discardPreparedImage(result);
          setError('Ảnh chưa rõ trang. Đang chụp lại.');
          speakNow(UNCLEAR_AUTO_MESSAGE);
          restartScanning();
        }
        return;
      }
      holdLock = addPage(result, stateAtCapture);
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
      if (!holdLock) {
        capturing.current = false;
        scan.finish();
      }
    }
  }, [addPage, engineRef, photoOutput, progress, restartScanning, scan]);

  /** Xem lại ảnh chụp tay chưa rõ trang: bỏ ảnh và chụp lại. */
  const retake = useCallback(() => {
    if (!review) return;
    discardPreparedImage(review);
    setReview(null);
    setError(null);
    capturing.current = false;
    scan.finish();
    restartScanning();
    speakNow(RETAKE_MESSAGE);
  }, [restartScanning, review, scan]);

  /** Xem lại ảnh chụp tay chưa rõ trang: vẫn dùng ảnh (vd. trang phẳng chiếm cả khung, không có mép giấy). */
  const useReviewed = useCallback(() => {
    if (!review) return;
    setReview(null);
    setError(null);
    if (!addPage(review, reviewState.current)) {
      capturing.current = false;
      scan.finish();
    }
  }, [addPage, review, scan]);

  /** Quay lại: bỏ các trang đã chụp mà chưa phân tích (xoá ảnh tạm). */
  const goBack = useCallback(() => {
    // Ảnh các trang đã chụp được xoá khi gỡ màn hình (effect dọn dẹp), như khi bấm nút Back của Android.
    router.back();
  }, []);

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
        const step = scan.step(detection, now);
        const { result, metrics, aspect } = step;
        captureHint.current = step.captureHint;
        lastFrame.current = { quad: metrics.quad, aspect };
        // Vừa chuyển sang ảnh mờ: tự lấy nét vào giữa trang một lần (người dùng vẫn có thể chạm màn hình).
        if (result.state === 'BLUR' && lastState.current !== 'BLUR') void focusCamera(undefined, false);
        lastState.current = result.state;
        void voice.update(result);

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
          // Thanh tiến độ trượt tuyến tính tới giá trị mới trong một nhịp UI nên tăng đều; về 0 thì tắt ngay.
          if (step.progress > 0) {
            progress.set(withTiming(step.progress, { duration: THRESHOLDS.uiIntervalMs, easing: Easing.linear }));
          } else {
            progress.set(0);
          }
          setProgressVisible(step.progress > 0);
          setDisplay({
            // Khung vẽ trượt mượt (glide) của Tracker; mờ dần khi mất dấu.
            quad: step.displayQuad,
            geometry: metrics.quad ? computeGeometry(metrics.quad, aspect) : null,
            brightness: metrics.brightness,
            sharpness: metrics.sharpness,
            fps: window.fps,
            aspect,
          });
        }
        if (step.shouldCapture) void capture(false);
      } catch (e) {
        reportAnalysisError(e instanceof Error ? e.message : String(e));
        return;
      }
      setAnalysisError((prev) => (prev === null ? prev : null));
    },
    [capture, focusCamera, progress, reportAnalysisError, scan, voice],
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
    scan.reset();
    captureHint.current = null;
  }, [engineRef, scan]);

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
    targetResolution: FRAME_RESOLUTION,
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
    if (moduleError) return;
    // Nạp sẵn model OCR trong lúc người dùng căn trang, để bước nhận dạng sau khi chụp nhanh hơn.
    DocScan.warmUp().catch((e) => console.warn('[scan] Không nạp sẵn được model OCR:', e));
  }, [moduleError]);

  useEffect(() => {
    if (!isActive) {
      stopSpeaking();
      // Rời màn / xuống nền: tắt micro (useVoiceCommand không tự tắt), quay lại thì hỏi lại.
      voiceRef.current.cancel();
      voice.reset();
      scan.reset();
      captureHint.current = null;
      announcedReady.current = false;
      lastState.current = 'NO_PAGE';
    } else if (askingRef.current) {
      askNext(pagesRef.current.length);
    }
    return () => stopSpeaking();
  }, [askNext, isActive, scan, voice, voiceRef]);

  // Rời màn / xuống nền: camera coi như đã tắt (đèn chỉ đặt lại sau khi camera chạy lại - onStarted).
  useEffect(() => {
    if (!isActive) return;
    return () => setCameraRunning(false);
  }, [isActive]);

  // Gỡ màn hình (kể cả nút Back của Android): tắt micro; trang đã chụp mà chưa đưa sang nhận dạng thì xoá ảnh tạm.
  useEffect(
    () => () => {
      voiceRef.current.cancel();
      if (handedOff.current) return;
      for (const p of pagesRef.current) discardPreparedImage(p);
      if (reviewRef.current) discardPreparedImage(reviewRef.current);
    },
    [reviewRef, voiceRef],
  );

  // Chưa có quyền camera: đọc hướng dẫn cho người dùng không nhìn màn hình.
  useEffect(() => {
    if (!loading && session && !hasPermission) speakNow(NO_PERMISSION_MESSAGE);
  }, [hasPermission, loading, session]);

  /** Camera bắt đầu chạy: báo sẵn sàng một lần cho mỗi lượt mở. */
  const onCameraStarted = useCallback(() => {
    setCameraRunning(true);
    if (announcedReady.current) return;
    announcedReady.current = true;
    // Đang hỏi lật trang / xem lại ảnh: không đọc "đã sẵn sàng" chen vào câu hỏi.
    if (capturing.current) return;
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

  const pageCount = pages.length;
  const statusText = processing
    ? 'Đang xử lý ảnh'
    : review
      ? 'Ảnh chưa rõ trang. Chụp lại, hoặc vẫn dùng ảnh này?'
      : asking
        ? `Đã chụp ${pageCount} trang. Lật trang tiếp, hay bắt đầu phân tích?`
        : messageFor(quality);
  const analyzeLabel = `Bắt đầu phân tích ${pageCount} trang`;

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
          {pageCount > 0 && !asking && <Text style={styles.pageCount}>Đã chụp {pageCount} trang</Text>}
          {asking && voiceCommand.listening && <Text style={styles.pageCount}>Đang nghe…</Text>}
          {progressVisible && !processing && !review && !asking && (
            <View style={styles.track}><Animated.View style={[styles.fill, progressStyle]} /></View>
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
            Lỗi nhận diện trang: {analysisError}. Bạn vẫn có thể bấm “Chụp ngay”.
          </Text>
        )}
        {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}
        {asking && voiceCommand.micNeeded && (
          <MicPermissionCard
            micNeeded={voiceCommand.micNeeded}
            onRequest={() => void voiceCommand.requestMic()}
            onDismiss={voiceCommand.dismissMic}
          />
        )}
        {asking ? (
          <View style={styles.controls}>
            <ActionButton label="Lật trang tiếp" hint="Chụp thêm trang sau" onPress={turnPage} />
            <ActionButton
              label={analyzeLabel}
              hint="Dừng chụp, nhận dạng các trang đã chụp rồi đọc"
              secondary
              onPress={analyzeAll}
            />
          </View>
        ) : review ? (
          <View style={styles.controls}>
            <ActionButton label="Chụp lại" hint="Bỏ ảnh này và chụp lại trang" onPress={retake} />
            <ActionButton
              label="Vẫn dùng ảnh này"
              hint="Dùng nguyên ảnh vừa chụp để nhận dạng"
              secondary
              onPress={useReviewed}
            />
          </View>
        ) : (
        <View style={styles.controls}>
          <ActionButton
            label={torch ? 'Tắt đèn' : 'Bật đèn'}
            hint="Bật đèn flash khi ánh sáng yếu"
            secondary
            onPress={toggleTorch}
          />
          {pageCount > 0 && (
            <ActionButton
              label={analyzeLabel}
              hint="Dừng chụp, nhận dạng các trang đã chụp rồi đọc"
              secondary
              disabled={processing}
              onPress={analyzeAll}
            />
          )}
          <ActionButton
            label={pageCount > 0 ? `Huỷ ${pageCount} trang đã chụp và quay lại` : 'Quay lại'}
            secondary
            disabled={processing}
            onPress={goBack}
          />
          <ActionButton
            label={processing ? 'Đang xử lý…' : 'Chụp ngay'}
            hint="Chụp thủ công nếu tự động chụp chưa hoạt động"
            disabled={processing}
            onPress={() => void capture(true)}
          />
        </View>
        )}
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
  pageCount: { color: '#cfe3f7', fontSize: 17, fontWeight: '600', marginTop: 6, textAlign: 'center' },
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
