import { THRESHOLDS } from './thresholds';
import type { QualityResult } from './types';

const DIRECTION_TEXT = {
  left: 'Di chuyển điện thoại sang trái',
  right: 'Di chuyển điện thoại sang phải',
  up: 'Di chuyển điện thoại lên trên',
  down: 'Di chuyển điện thoại xuống dưới',
} as const;

const SIDE_TEXT = { left: 'sang trái', right: 'sang phải', up: 'lên trên', down: 'xuống dưới' } as const;

/** Lời nhắc tiếng Việt cho một kết quả đánh giá. */
export function messageFor(result: QualityResult): string {
  switch (result.state) {
    case 'READY':
      return 'Giữ yên điện thoại, sắp chụp';
    case 'NO_PAGE':
      return 'Không phát hiện trang sách. Hãy hướng camera vào trang cần đọc';
    case 'BLOCKED':
      return 'Camera đang bị che hoặc không thấy gì. Hãy hướng camera vào trang sách';
    case 'TOO_DARK':
      return 'Ánh sáng yếu. Hãy bấm nút Bật đèn ở cuối màn hình hoặc tới chỗ sáng hơn';
    case 'BLUR':
      return 'Ảnh bị mờ. Hãy chạm vào màn hình để camera lấy nét, rồi giữ chắc tay';
    case 'CUT_OFF':
      return `Trang bị cắt mất một phần. Hãy dịch điện thoại ${SIDE_TEXT[result.direction ?? 'left']}`;
    case 'TILT':
      return 'Trang đang bị nghiêng. Hãy xoay điện thoại cho thẳng';
    case 'PERSPECTIVE':
      return 'Hãy giữ điện thoại song song với trang giấy';
    case 'TOO_FAR':
      return 'Hãy lại gần trang giấy hơn';
    case 'TOO_CLOSE':
      return 'Hãy đưa điện thoại ra xa trang giấy';
    case 'OFF_CENTER':
      return DIRECTION_TEXT[result.direction ?? 'left'];
  }
}

function keyFor(result: QualityResult): string {
  return result.state === 'OFF_CENTER' || result.state === 'CUT_OFF' ? `${result.state}:${result.direction}` : result.state;
}

export type Speaker = { speak: (text: string) => void; isSpeaking: () => Promise<boolean> };

/**
 * Chống lặp lời nhắc: chỉ nói khi trạng thái đổi (và đã qua khoảng cách tối thiểu)
 * hoặc khi cùng trạng thái kéo dài quá `voiceRepeatMs`; không ngắt lời đang đọc.
 * Lời "giữ yên" (READY) chỉ nói một lần cho mỗi lượt READY.
 */
export function createVoiceGuide(speaker: Speaker, now: () => number = Date.now) {
  let lastKey: string | null = null;
  let lastSpokenAt = -Infinity;
  let busy = false;

  return {
    async update(result: QualityResult): Promise<void> {
      if (busy) return;
      const key = keyFor(result);
      const elapsed = now() - lastSpokenAt;
      const changed = key !== lastKey;
      if (changed ? elapsed < THRESHOLDS.voiceMinGapMs : elapsed < THRESHOLDS.voiceRepeatMs) return;
      if (key === 'READY' && !changed) return;
      busy = true;
      try {
        if (await speaker.isSpeaking()) return;
        lastKey = key;
        lastSpokenAt = now();
        speaker.speak(messageFor(result));
      } finally {
        busy = false;
      }
    },
    reset() {
      lastKey = null;
      lastSpokenAt = -Infinity;
    },
  };
}
