import { THRESHOLDS } from './thresholds';
import type { ScanState } from './types';

export type AutoCaptureOptions = { requiredFrames?: number; cooldownMs?: number };

/**
 * Máy trạng thái tự chụp: searching -> capturing -> cooldown.
 * `feed` trả true đúng một lần khi đủ N khung READY liên tiếp và không đang chụp/chờ.
 */
export function createAutoCapture(options: AutoCaptureOptions = {}, now: () => number = Date.now) {
  const requiredFrames = options.requiredFrames ?? THRESHOLDS.requiredReadyFrames;
  const cooldownMs = options.cooldownMs ?? THRESHOLDS.captureCooldownMs;
  let phase: 'searching' | 'capturing' | 'cooldown' = 'searching';
  let readyCount = 0;
  let cooldownUntil = 0;

  return {
    feed(state: ScanState): boolean {
      if (phase === 'capturing') return false;
      if (phase === 'cooldown') {
        if (now() < cooldownUntil) return false;
        phase = 'searching';
        readyCount = 0;
      }
      readyCount = state === 'READY' ? readyCount + 1 : 0;
      if (readyCount >= requiredFrames) {
        phase = 'capturing';
        readyCount = 0;
        return true;
      }
      return false;
    },
    /** Gọi khi chụp xong (thành công hay lỗi) để bắt đầu thời gian chờ chống trùng. */
    finish() {
      phase = 'cooldown';
      cooldownUntil = now() + cooldownMs;
      readyCount = 0;
    },
    /** Dùng khi người dùng bấm chụp thủ công để chặn tự chụp chen vào. */
    lock() {
      phase = 'capturing';
      readyCount = 0;
    },
    /** Tiến độ 0..1 tới lúc tự chụp. */
    progress(): number {
      return Math.min(1, readyCount / requiredFrames);
    },
  };
}
