import * as Speech from 'expo-speech';
import type { Speaker } from './voiceGuide';

/** Bộ đọc tiếng Việt dùng cho hướng dẫn chụp. Câu mới luôn thay câu đang đọc dở. */
export const vietnameseSpeaker: Speaker = {
  speak(text) {
    Speech.speak(text, { language: 'vi-VN', rate: 1.0 });
  },
  isSpeaking: () => Speech.isSpeakingAsync(),
};

export function speakNow(text: string): void {
  Speech.stop();
  Speech.speak(text, { language: 'vi-VN', rate: 1.0 });
}

export function stopSpeaking(): void {
  Speech.stop();
}
