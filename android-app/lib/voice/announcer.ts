import * as Speech from 'expo-speech';

/** Đọc thông báo, xếp hàng sau câu đang đọc (không ngắt). Lỗi TTS chỉ ghi log. */
export function announce(text: string): void {
  if (!text.trim()) return;
  Speech.speak(text, {
    language: 'vi-VN',
    rate: 1.0,
    onError: (error) => console.warn('[voice] Lỗi đọc thông báo:', error),
  });
}

/** Ngắt mọi giọng đang đọc rồi đọc thông báo ngay. */
export function announceNow(text: string): void {
  Speech.stop();
  announce(text);
}

/**
 * Đọc xong mới resolve (để micro không thu lại giọng đọc của chính app).
 * Có timeout dự phòng vì onDone có thể không được gọi nếu TTS bị ngắt.
 */
export function speakAndWait(text: string, timeoutMs = 4000): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    const timer = setTimeout(finish, timeoutMs);
    Speech.speak(text, {
      language: 'vi-VN',
      rate: 1.0,
      onDone: () => {
        clearTimeout(timer);
        finish();
      },
      onStopped: () => {
        clearTimeout(timer);
        finish();
      },
      onError: () => {
        clearTimeout(timer);
        finish();
      },
    });
  });
}
