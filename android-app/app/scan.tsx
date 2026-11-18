import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, useFrameOutput, usePhotoOutput } from 'react-native-vision-camera';
import { scheduleOnRN } from 'react-native-worklets';
import MetricsPanel, { type DisplayMetrics } from '../components/MetricsPanel';
import PageOverlay from '../components/PageOverlay';
import { useAuth } from '../contexts/AuthContext';
import { useCameraSession } from '../hooks/useCameraSession';
import { takePhoto } from '../lib/pickers';
import { createAutoCapture } from '../lib/scan/autoCapture';
import { analyzeGray } from '../lib/scan/detectPage';
import { downsampleGray } from '../lib/scan/frame';
import { preprocessPhoto } from '../lib/scan/preprocess';
import { computeGeometry, evaluateQuality } from '../lib/scan/quality';
import { runOpenCvSelfTest } from '../lib/scan/selfTest';
import { createStabilizer } from '../lib/scan/stabilizer';
import { speakNow, stopSpeaking, vietnameseSpeaker } from '../lib/scan/speech';
import { THRESHOLDS } from '../lib/scan/thresholds';
import type { QualityResult, Quad } from '../lib/scan/types';
import { createVoiceGuide, messageFor } from '../lib/scan/voiceGuide';

type Display = DisplayMetrics & { quad: Quad | null; aspect: number };
const EMPTY_DISPLAY: Display = { quad: null, geometry: null, brightness: 0, sharpness: 0, fps: 0, aspect: 9 / 16 };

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
  const [selfTest, setSelfTest] = useState<{ ok: boolean; text: string } | null>(null);

  const autoCapture = useRef(createAutoCapture()).current;
  const voice = useMemo(() => createVoiceGuide(vietnameseSpeaker), []);
  const capturing = useRef(false);
  const stabilizer = useRef(createStabilizer()).current;
  const lastUiUpdate = useRef(0);
  const fpsWindow = useRef({ start: 0, frames: 0, fps: 0 });

  const capture = useCallback(async () => {
    if (capturing.current) return;
    capturing.current = true;
    autoCapture.lock();
    setProcessing(true);
    setError(null);
    speakNow('Đang chụp. Vui lòng giữ yên');
    try {
      const file = await photoOutput.capturePhotoToFile({}, {});
      const result = await preprocessPhoto(file.filePath);
      stopSpeaking();
      router.replace({
        pathname: '/source-preview',
        params: {
          uri: result.uri,
          name: result.name,
          mimeType: result.mimeType,
          size: result.size == null ? '' : String(result.size),
          sourceType: 'camera',
        },
      });
    } catch (e) {
      const raw = e instanceof Error ? e.message : '';
      console.warn('[scan] Lỗi chụp ảnh:', raw);
      // Hiển thị tối đa một đoạn ngắn; chỉ đọc to một câu cố định, không đọc nguyên thông báo lỗi thô.
      setError(raw ? `Không thể chụp ảnh: ${raw.slice(0, 200)}` : 'Không thể chụp ảnh. Vui lòng thử lại.');
      speakNow('Không thể chụp ảnh. Vui lòng thử lại');
    } finally {
      setProcessing(false);
      capturing.current = false;
      autoCapture.finish();
    }
  }, [autoCapture, photoOutput]);

  const handleAnalysis = useCallback(
    (frameBytes: ArrayBufferLike | Uint8Array, width: number, height: number) => {
      if (capturing.current) return;
      try {
        const now = Date.now();
        const aspect = width / height;
        // Dữ liệu đi qua worklet dưới dạng ArrayBuffer; dựng lại Uint8Array ở luồng JS.
        const data = frameBytes instanceof Uint8Array ? frameBytes : new Uint8Array(frameBytes);
        const metrics = stabilizer.smoothMetrics(analyzeGray(data, width, height));
        const result = stabilizer.settle(evaluateQuality(metrics, aspect));
        void voice.update(result);
        const shouldCapture = autoCapture.feed(result.state);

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
            quad: metrics.quad,
            geometry: metrics.quad ? computeGeometry(metrics.quad, aspect) : null,
            brightness: metrics.brightness,
            sharpness: metrics.sharpness,
            fps: window.fps,
            aspect,
          });
        }
        if (shouldCapture) void capture();
      } catch (e) {
        // Không nuốt lỗi: hiện lên màn hình để biết OpenCV/khung hình có vấn đề.
        // Người dùng vẫn có nút chụp thủ công.
        const message = e instanceof Error ? e.message : String(e);
        console.warn('[scan] Lỗi phân tích khung hình:', message);
        setAnalysisError((prev) => (prev === message ? prev : message));
        return;
      }
      setAnalysisError((prev) => (prev === null ? prev : null));
    },
    [autoCapture, capture, stabilizer, voice],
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
          const plane = frame.getPlanes()[0];
          const { data, width, height } = downsampleGray(
            new Uint8Array(plane.getPixelBuffer()),
            frame.width,
            frame.height,
            plane.bytesPerRow,
            frame.orientation,
            THRESHOLDS.analysisWidth,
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
    try {
      const { summary, checks } = runOpenCvSelfTest();
      const ok = checks.every((c) => c.ok);
      console.log('[scan]', summary);
      setSelfTest({ ok, text: summary });
    } catch (e) {
      const text = `Tự kiểm tra OpenCV không chạy được: ${e instanceof Error ? e.message : String(e)}`;
      console.warn('[scan]', text);
      setSelfTest({ ok: false, text });
    }
  }, []);

  useEffect(() => {
    if (!isActive) {
      stopSpeaking();
      voice.reset();
      stabilizer.reset();
    }
    return () => stopSpeaking();
  }, [isActive, stabilizer, voice]);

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
      <Camera
        style={StyleSheet.absoluteFill}
        device="back"
        isActive={isActive}
        outputs={[photoOutput, frameOutput]}
        resizeMode="contain"
      />
      <PageOverlay quad={display.quad} aspect={display.aspect} ready={quality.state === 'READY'} />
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
        {selfTest && !selfTest.ok && (
          <Text accessibilityLiveRegion="assertive" style={styles.error}>{selfTest.text}</Text>
        )}
        {analysisError && (
          <Text accessibilityLiveRegion="assertive" style={styles.error}>
            Lỗi nhận diện trang: {analysisError}. Bạn vẫn có thể bấm "Chụp ngay".
          </Text>
        )}
        {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}
        <View style={styles.controls}>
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
