import { THRESHOLDS } from './thresholds';
import type { QualityResult } from './types';

const DIRECTION_TEXT = {
  left: 'Di chuyển điện thoại sang trái',
  right: 'Di chuyển điện thoại sang phải',
  up: 'Di chuyển điện thoại lên trên',
  down: 'Di chuyển điện thoại xuống dưới',
} as const;

const SIDE_TEXT = { left: 'sang trái', right: 'sang phải', up: 'lên trên', down: 'xuống dưới' } as const;

/** Phía điện thoại (cầm dọc, nhìn màn hình) ứng với phía trang đang ở xa hơn. */
const PHONE_SIDE_TEXT = { up: 'Đầu trên', down: 'Đầu dưới', left: 'Cạnh trái', right: 'Cạnh phải' } as const;

const ROTATION_TEXT = {
  cw: 'Trang đang bị nghiêng. Hãy xoay nhẹ điện thoại sang phải, theo chiều kim đồng hồ',
  ccw: 'Trang đang bị nghiêng. Hãy xoay nhẹ điện thoại sang trái, ngược chiều kim đồng hồ',
} as const;

const SIDE_NAME = { left: 'trang bên trái', right: 'trang bên phải' } as const;

const SEARCH_FARTHER =
  'Vẫn chưa thấy trang. Hãy nâng điện thoại ra xa, cách trang khoảng 30 phân, và để cả trang nằm trong khung';
const SEARCH_MANUAL = `${SEARCH_FARTHER}. Nếu vẫn không được, hãy bấm nút Chụp ngay ở cuối màn hình`;

function searchText(result: QualityResult, base: string): string {
  if (result.hint === 'manual') return SEARCH_MANUAL;
  if (result.hint === 'farther') return SEARCH_FARTHER;
  return base;
}

/** Lời nhắc tiếng Việt cho một kết quả đánh giá. */
export function messageFor(result: QualityResult): string {
  switch (result.state) {
    case 'READY':
      return result.side ? `Giữ yên điện thoại, sắp chụp ${SIDE_NAME[result.side]}` : 'Giữ yên điện thoại, sắp chụp';
    case 'SPREAD':
      return result.side === 'right'
        ? 'Hãy đưa camera sang trang bên phải'
        : 'Phát hiện sách mở hai trang, sẽ chụp từng trang. Hãy đưa camera lại gần trang bên trái';
    case 'NO_PAGE':
      return searchText(result, 'Không phát hiện trang sách. Hãy hướng camera vào trang cần đọc');
    case 'BLOCKED':
      return searchText(result, 'Camera đang bị che hoặc không thấy gì. Hãy hướng camera vào trang sách');
    case 'TOO_DARK':
      return 'Ánh sáng yếu. Hãy bấm nút Bật đèn ở cuối màn hình hoặc tới chỗ sáng hơn';
    case 'BLUR':
      return 'Ảnh bị mờ. Hãy chạm vào màn hình để camera lấy nét, rồi giữ chắc tay';
    case 'CUT_OFF':
      return `Trang bị cắt mất một phần. Hãy dịch điện thoại ${SIDE_TEXT[result.direction ?? 'left']}`;
    case 'TILT':
      return result.rotation ? ROTATION_TEXT[result.rotation] : 'Trang đang bị nghiêng. Hãy xoay điện thoại cho thẳng';
    case 'PERSPECTIVE': {
      if (!result.direction) return 'Hãy giữ điện thoại song song với trang giấy';
      const side = PHONE_SIDE_TEXT[result.direction];
      return `${side} điện thoại đang cao hơn. Hãy hạ nhẹ ${side.toLowerCase()} xuống cho song song với trang`;
    }
    case 'TOO_FAR':
      return 'Hãy lại gần trang giấy hơn';
    case 'TOO_CLOSE':
      return 'Hãy đưa điện thoại ra xa trang giấy';
    case 'OFF_CENTER':
      return DIRECTION_TEXT[result.direction ?? 'left'];
  }
}

/** Khoá chống lặp: cùng trạng thái nhưng đổi hướng / chiều xoay / gợi ý thì coi là lời nhắc mới. */
export function keyFor(result: QualityResult): string {
  return [result.state, result.direction, result.rotation, result.hint, result.side].filter(Boolean).join(':');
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
