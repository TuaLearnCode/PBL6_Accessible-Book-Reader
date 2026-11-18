import * as Speech from 'expo-speech';
import type { Speaker } from './voiceGuide';

/** expo-speech từ chối chuỗi quá dài (giới hạn 4000); lời nhắc thực tế chỉ vài chục ký tự. */
const MAX_SPEECH_CHARS = 200;

function say(text: string): void {
  const clean = text.trim().slice(0, MAX_SPEECH_CHARS);
  if (!clean) return;
  // Lỗi đọc giọng nói không được làm hỏng màn hình quét: chỉ ghi log.
  Speech.speak(clean, {
    language: 'vi-VN',
    rate: 1.0,
    onError: (error) => console.warn('[scan] Lỗi đọc giọng nói:', error),
  });
}

/** Bộ đọc tiếng Việt dùng cho hướng dẫn chụp. */
export const vietnameseSpeaker: Speaker = {
  speak: say,
  isSpeaking: () => Speech.isSpeakingAsync().catch(() => false),
};

/** Ngắt câu đang đọc dở rồi đọc câu mới. */
export function speakNow(text: string): void {
  Speech.stop();
  say(text);
}

export function stopSpeaking(): void {
  Speech.stop();
}
