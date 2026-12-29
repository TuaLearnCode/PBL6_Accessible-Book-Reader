import { THRESHOLDS } from './thresholds';
import type { FrameMetrics, QualityResult } from './types';

function sameResult(a: QualityResult, b: QualityResult): boolean {
  return a.state === b.state && a.direction === b.direction && a.rotation === b.rotation;
}

/**
 * Làm mượt kết quả theo thời gian để tránh nhấp nháy (khung trang do Tracker của doclayout/Scan lo):
 * - EMA cho độ sáng và độ nét;
 * - hysteresis: trạng thái mới phải giữ `stateHoldFrames` khung liên tiếp mới được chấp nhận.
 */
export function createStabilizer(alpha: number = THRESHOLDS.emaAlpha) {
  let smooth: FrameMetrics | null = null;
  let stable: QualityResult = { state: 'NO_PAGE' };
  let candidate: QualityResult | null = null;
  let candidateCount = 0;

  const blend = (prev: number, next: number) => prev + alpha * (next - prev);

  return {
    /**
     * Làm mượt độ sáng và độ nét bằng EMA. Khung trang (`quad`) đã được Tracker lọc (One Euro, xác nhận, giữ/mờ)
     * nên giữ nguyên.
     */
    smoothMetrics(raw: FrameMetrics): FrameMetrics {
      smooth = smooth
        ? { ...raw, brightness: blend(smooth.brightness, raw.brightness), sharpness: blend(smooth.sharpness, raw.sharpness) }
        : { ...raw };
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
      stable = { state: 'NO_PAGE' };
      candidate = null;
      candidateCount = 0;
    },
  };
}
