import { THRESHOLDS } from './thresholds';
import type { FrameMetrics, Point, QualityResult, Quad } from './types';

function sameResult(a: QualityResult, b: QualityResult): boolean {
  return a.state === b.state && a.direction === b.direction;
}

function jump(a: Quad, b: Quad): number {
  let max = 0;
  for (let i = 0; i < 4; i += 1) max = Math.max(max, Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y));
  return max;
}

/**
 * Làm mượt kết quả theo thời gian để tránh nhấp nháy:
 * - EMA cho toạ độ 4 góc, độ sáng và độ nét;
 * - mất trang vài khung liền vẫn giữ trang cũ (lostPageFrames);
 * - hysteresis: trạng thái mới phải giữ `stateHoldFrames` khung liên tiếp mới được chấp nhận.
 */
export function createStabilizer(alpha: number = THRESHOLDS.emaAlpha) {
  let smooth: FrameMetrics | null = null;
  let missing = 0;
  let stable: QualityResult = { state: 'NO_PAGE' };
  let candidate: QualityResult | null = null;
  let candidateCount = 0;

  const blend = (prev: number, next: number) => prev + alpha * (next - prev);

  return {
    smoothMetrics(raw: FrameMetrics): FrameMetrics {
      if (!raw.quad) {
        missing += 1;
        if (smooth && missing < THRESHOLDS.lostPageFrames) return smooth;
        smooth = { ...raw };
        return smooth;
      }
      missing = 0;
      if (!smooth || !smooth.quad || jump(smooth.quad, raw.quad) > 0.25) {
        // Lần đầu thấy trang hoặc trang nhảy sang vị trí khác: bắt đầu lại, không kéo từ vị trí cũ.
        smooth = { ...raw };
        return smooth;
      }
      const prev = smooth.quad;
      const quad = raw.quad.map((p, i): Point => ({
        x: blend(prev[i].x, p.x),
        y: blend(prev[i].y, p.y),
      })) as Quad;
      smooth = {
        quad,
        brightness: blend(smooth.brightness, raw.brightness),
        sharpness: blend(smooth.sharpness, raw.sharpness),
      };
      return smooth;
    },

    /** Trả trạng thái đã qua hysteresis. */
    settle(result: QualityResult): QualityResult {
      if (sameResult(result, stable)) {
        candidate = null;
        candidateCount = 0;
        return stable;
      }
      if (candidate && sameResult(result, candidate)) {
        candidateCount += 1;
      } else {
        candidate = result;
        candidateCount = 1;
      }
      if (candidateCount >= THRESHOLDS.stateHoldFrames) {
        stable = result;
        candidate = null;
        candidateCount = 0;
      }
      return stable;
    },

    reset() {
      smooth = null;
      missing = 0;
      stable = { state: 'NO_PAGE' };
      candidate = null;
      candidateCount = 0;
    },
  };
}
