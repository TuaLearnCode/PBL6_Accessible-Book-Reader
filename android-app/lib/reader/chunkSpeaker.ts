import * as Speech from 'expo-speech';
import type { TtsEngine } from './ReadingController';

/**
 * TTS tiếng Việt cho Reading Controller. Controller đã tách văn bản thành các câu ngắn nên mỗi lần
 * gọi chỉ đọc một câu; onDone báo hiệu để controller đọc câu kế tiếp.
 * (Không dùng speech.ts của lib/scan vì nó cắt 200 ký tự và chỉ dành cho lời nhắc chụp ảnh.)
 */
export const expoTts: TtsEngine = {
  speak(text, { rate, onDone, onError }) {
    Speech.speak(text, { language: 'vi-VN', rate, onDone, onError });
  },
  stop() {
    Speech.stop();
  },
};
