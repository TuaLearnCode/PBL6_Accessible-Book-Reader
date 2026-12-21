import { forwardRef, useCallback, useImperativeHandle, useRef, type ComponentType, type RefAttributes } from 'react';
import { StyleSheet } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import { SCANNER_HTML } from '../lib/scan/web/scannerPage.generated';

// react-native-webview 14.0.1 khai báo `class WebView<P = undefined>` nên props thành `WebViewProps & undefined` = never.
// Ép lại kiểu cho đúng; runtime không đổi (như doclayout/Scan/App/src/scanner/ScannerView.tsx).
type WebViewInstance = WebView<object>;
const TypedWebView = WebView as unknown as ComponentType<WebViewProps & RefAttributes<WebViewInstance>>;

/** Kết quả docdetect_v3 (wasm) cho một khung, cùng ý nghĩa với DocDetectResult của module JNI. */
export type WasmDetection = {
  found: boolean;
  /** 0 = found, 1 = none, 2 = low_contrast (dd3_reason). */
  reason: number;
  confidence: number;
  /** 8 số chuẩn hoá TL, TR, BR, BL trên khung detect. */
  corners: number[];
  area: number;
  sharpness: number;
  ms: number;
  score: number;
  method: number;
  candidates: number;
};

export type WasmFrame = {
  /** Cỡ khung đã thu nhỏ gửi detect (cùng tỉ lệ với khung camera). */
  width: number;
  height: number;
  detection: WasmDetection;
  /** Độ sáng trung bình vùng trang (0..255), như pageBrightness của đường JNI. */
  brightness: number;
};

/** data: JPEG base64 nguyên khung camera. */
export type WasmCaptured = { data: string; width: number; height: number };

export type WasmCameraHandle = {
  /** Chụp nguyên khung camera; khung hình đứng yên cho tới khi gọi resume(). */
  capture(timeoutMs?: number): Promise<WasmCaptured>;
  resume(): void;
  setTorch(on: boolean): void;
  /** Lấy nét tại điểm chuẩn hoá (0..1) trên khung camera; máy không hỗ trợ thì bỏ qua. */
  focus(point: { x: number; y: number }): void;
};

type Props = {
  /** Khoảng cách tối thiểu giữa hai lần detect (ms). */
  intervalMs: number;
  /** Cạnh dài khung gửi detect. */
  detectSide: number;
  onEngine?: (ok: boolean, info?: string) => void;
  onCameraStarted?: (size: { width: number; height: number }) => void;
  onCameraStopped?: () => void;
  onFrame?: (frame: WasmFrame) => void;
  onDetectError?: (message: string) => void;
  onTorch?: (on: boolean, ok: boolean, message?: string) => void;
  /** Lỗi camera/WebView (getUserMedia bị từ chối, WebView không hỗ trợ...). */
  onError?: (message: string) => void;
};

type Pending = { resolve: (c: WasmCaptured) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> };

/**
 * Camera + docdetect_v3 biên dịch sang WebAssembly bằng Emscripten (modules/docscan/wasm), chạy trong WebView vì Hermes
 * không có WebAssembly. Trang (web/scanner) chỉ lấy khung, detect và chụp; Tracker/đánh giá chất lượng/giọng nói vẫn ở
 * app. baseUrl https://localhost để trang là "secure context" — điều kiện của getUserMedia; quyền CAMERA của app được
 * cấp lại cho WebView qua mediaCapturePermissionGrantType="grant".
 */
const WasmCameraView = forwardRef<WasmCameraHandle, Props>(function WasmCameraView(props, ref) {
  const webview = useRef<WebViewInstance>(null);
  const pending = useRef(new Map<number, Pending>());
  const nextId = useRef(1);
  const handlers = useRef(props);
  handlers.current = props;

  const post = useCallback((msg: object) => {
    webview.current?.injectJavaScript(`window.__rn && window.__rn(${JSON.stringify(msg)}); true;`);
  }, []);

  const sendConfig = useCallback(() => {
    post({ type: 'config', intervalMs: handlers.current.intervalMs, detectSide: handlers.current.detectSide });
  }, [post]);

  useImperativeHandle(
    ref,
    () => ({
      capture(timeoutMs = 15000) {
        const id = nextId.current++;
        return new Promise<WasmCaptured>((resolve, reject) => {
          const timer = setTimeout(() => {
            pending.current.delete(id);
            reject(new Error('Chụp ảnh quá lâu'));
          }, timeoutMs);
          pending.current.set(id, { resolve, reject, timer });
          post({ type: 'capture', id });
        });
      },
      resume: () => post({ type: 'resume' }),
      setTorch: (on) => post({ type: 'torch', on }),
      focus: ({ x, y }) => post({ type: 'focus', x, y }),
    }),
    [post],
  );

  const settle = (id: number, fn: (p: Pending) => void) => {
    const p = pending.current.get(id);
    if (!p) return;
    pending.current.delete(id);
    clearTimeout(p.timer);
    fn(p);
  };

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      let msg: any;
      try {
        msg = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      const h = handlers.current;
      switch (msg.type) {
        case 'engine':
          sendConfig();
          h.onEngine?.(!!msg.ok, msg.ok ? msg.version : msg.message);
          break;
        case 'camera':
          sendConfig();
          h.onCameraStarted?.({ width: msg.width, height: msg.height });
          break;
        case 'cameraStopped':
          h.onCameraStopped?.();
          break;
        case 'detect':
          h.onFrame?.({ width: msg.w, height: msg.h, detection: msg.result, brightness: msg.brightness });
          break;
        case 'detectError':
          h.onDetectError?.(String(msg.message));
          break;
        case 'torch':
          h.onTorch?.(!!msg.on, !!msg.ok, msg.message);
          break;
        case 'error':
          h.onError?.(String(msg.message));
          break;
        case 'captured':
          settle(msg.id, (p) => p.resolve({ data: msg.data, width: msg.width, height: msg.height }));
          break;
        case 'captureError':
          settle(msg.id, (p) => p.reject(new Error(String(msg.message))));
          break;
      }
    },
    [sendConfig],
  );

  return (
    <TypedWebView
      ref={webview}
      style={styles.webview}
      containerStyle={StyleSheet.absoluteFill}
      source={{ html: SCANNER_HTML, baseUrl: 'https://localhost' }}
      originWhitelist={['*']}
      javaScriptEnabled
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      mediaCapturePermissionGrantType="grant"
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      onMessage={onMessage}
      onError={(e) => handlers.current.onError?.(e.nativeEvent.description)}
      // Trình đọc màn hình đọc banner/nút của app, không đọc nội dung WebView.
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    />
  );
});

export default WasmCameraView;

const styles = StyleSheet.create({
  webview: { flex: 1, backgroundColor: '#0b1620' },
});
