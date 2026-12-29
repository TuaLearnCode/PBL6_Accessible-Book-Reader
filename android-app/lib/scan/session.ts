import { createAutoCapture, type AutoCaptureOptions } from './autoCapture';
import { evaluateQuality } from './quality';
import { createStabilizer } from './stabilizer';
import { THRESHOLDS } from './thresholds';
import {
  createTracker,
  currentTracked,
  stepTracker,
  steadyProgress,
  updateTracker,
  type Corners,
  type TrackerOptions,
} from './tracker';
import type { FrameMetrics, PageSide, QualityResult, Quad } from './types';

/** Một lần detect, đã quy về dạng chung cho cả hai nguồn (docdetect_v3 wasm trong WebView / JNI). */
export type Detection = {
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

/** Khung Tracker + tỉ lệ khung phân tích, gửi kèm khi chụp để nắn trang. */
export type CaptureHint = { corners: Corners; aspect: number };

export type ScanStep = {
  /** Kết quả đánh giá đã qua hysteresis (kèm gợi ý khi lâu không thấy trang). */
  result: QualityResult;
  /** Tiến độ tự chụp 0..1, tăng đều theo thời gian đứng yên. */
  progress: number;
  /** True đúng một lần khi đủ điều kiện tự chụp. */
  shouldCapture: boolean;
  /** Khung vẽ trượt mượt của Tracker (null khi mất dấu / đã mờ). */
  displayQuad: Quad | null;
  /** Số đo đã làm mượt (quad = khung Tracker còn hiệu lực). */
  metrics: FrameMetrics;
  aspect: number;
  captureHint: CaptureHint | null;
  steady: boolean;
};

export type ScanSessionOptions = {
  autoCapture?: AutoCaptureOptions;
  tracker?: Partial<TrackerOptions>;
  /** Đồng hồ cho thời gian chờ sau khi chụp (test truyền đồng hồ giả). */
  clock?: () => number;
};

/** 8 số [x0,y0,...,x3,y3] (Tracker) -> 4 góc TL, TR, BR, BL. */
export function toQuad(c: Corners): Quad {
  return [{ x: c[0], y: c[1] }, { x: c[2], y: c[3] }, { x: c[4], y: c[5] }, { x: c[6], y: c[7] }];
}

/**
 * Lõi của màn quét, không phụ thuộc React/camera: Tracker lọc khung qua các lần detect, đánh giá chất lượng,
 * làm mượt, gợi ý khi lâu không thấy trang, tiến độ và quyết định tự chụp. Màn hình (app/scan.tsx) và test e2e
 * (engine thật) dùng chung.
 */
export function createScanSession(options: ScanSessionOptions = {}) {
  const autoCapture = createAutoCapture(options.autoCapture, options.clock);
  const stabilizer = createStabilizer();
  let tracker = createTracker(options.tracker);
  let lastAnalysisAt = 0;
  let noPageSince: number | null = null;
  /** Sách mở hai trang: trang cần chụp tiếp (null = không ở chế độ hai trang). */
  let spreadTarget: PageSide | null = null;

  /** Gặp sách mở hai trang lần đầu thì bắt đầu từ trang trái; đang ở chế độ hai trang thì gắn trang cần chụp. */
  function withSpread(result: QualityResult): QualityResult {
    if (result.state === 'SPREAD' && spreadTarget === null) spreadTarget = 'left';
    return spreadTarget ? { ...result, side: spreadTarget } : result;
  }

  /** Gắn gợi ý thêm khi trạng thái "không thấy trang" kéo dài. */
  function withSearchHint(result: QualityResult, now: number): QualityResult {
    if (result.state !== 'NO_PAGE' && result.state !== 'BLOCKED') {
      noPageSince = null;
      return result;
    }
    if (noPageSince === null) noPageSince = now;
    const elapsed = now - noPageSince;
    if (elapsed >= THRESHOLDS.noPageManualMs) return { ...result, hint: 'manual' };
    if (elapsed >= THRESHOLDS.noPageFartherMs) return { ...result, hint: 'farther' };
    return result;
  }

  return {
    step(detection: Detection, now: number): ScanStep {
      const aspect = detection.width / detection.height;
      updateTracker(tracker, detection.corners, now);
      const dt = lastAnalysisAt ? Math.min(100, now - lastAnalysisAt) : 16;
      lastAnalysisAt = now;
      const tracked = stepTracker(tracker, now, dt);
      const current = currentTracked(tracker, now);
      const quad = current ? toQuad(current) : null;
      const metrics = stabilizer.smoothMetrics({
        quad,
        brightness: detection.brightness(quad),
        sharpness: detection.sharpness,
        blocked: detection.blocked,
      });
      const result = withSpread(withSearchHint(stabilizer.settle(evaluateQuality(metrics, aspect)), now));
      const ready = result.state === 'READY';
      // Tự chụp khi đạt mọi điều kiện VÀ Tracker báo đứng yên (như nút chụp chuyển xanh ở doclayout/Scan).
      const shouldCapture = autoCapture.feed(ready && tracked.steady ? 'READY' : 'NO_PAGE');
      return {
        result,
        progress: ready ? steadyProgress(tracker, now) : 0,
        shouldCapture,
        displayQuad: tracked.quad && tracked.opacity > 0.05 ? toQuad(tracked.quad) : null,
        metrics,
        aspect,
        captureHint: current ? { corners: current, aspect } : null,
        steady: tracked.steady,
      };
    },
    /** Bỏ trạng thái theo dõi (đổi nguồn camera, rời màn hình, chụp lại). Không đụng tới thời gian chờ sau chụp. */
    reset() {
      tracker = createTracker(options.tracker);
      stabilizer.reset();
      lastAnalysisAt = 0;
      noPageSince = null;
    },
    /**
     * Đã lưu một trang vừa chụp. Ở chế độ hai trang (và ảnh không phải chụp cả hai trang một lúc - `wasSpread`) thì
     * chuyển trang trái -> phải -> xong. Trả trang vừa chụp (null nếu không ở chế độ hai trang).
     */
    pageCaptured(wasSpread: boolean): PageSide | null {
      const captured = spreadTarget;
      if (captured === null || wasSpread) return null;
      spreadTarget = captured === 'left' ? 'right' : null;
      return captured;
    },
    /** Trang cần chụp tiếp của sách mở hai trang (null = không ở chế độ hai trang). */
    spreadTarget: () => spreadTarget,
    /** Bỏ chế độ hai trang (lật sang trang mới). */
    resetSpread() {
      spreadTarget = null;
    },
    /** Chặn tự chụp chen vào (đang chụp thủ công / đang xem lại ảnh). */
    lock: () => autoCapture.lock(),
    /** Chụp xong (thành công hay lỗi): bắt đầu thời gian chờ chống chụp trùng. */
    finish: () => autoCapture.finish(),
  };
}

export type ScanSession = ReturnType<typeof createScanSession>;
