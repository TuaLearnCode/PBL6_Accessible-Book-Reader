/**
 * Nhận dạng giọng nói bằng SpeechRecognizer của Android (qua expo-speech-recognition).
 * Native module được nạp lười và bọc try/catch: bản build cũ chưa có module thì app vẫn chạy,
 * chỉ không có lệnh giọng nói (cần build EAS mới để có).
 */
export type RecognizerEvents = {
  /** Các cách nghe được (tốt nhất trước) của câu lệnh cuối cùng. */
  onResult: (alternatives: string[]) => void;
  onError: (code: string) => void;
  onEnd: () => void;
};

/** granted: đã có quyền micro; ask: chưa có nhưng còn hỏi được; blocked: bị chặn (từ chối vĩnh viễn) - phải bật trong Cài đặt. */
export type MicPermission = 'granted' | 'ask' | 'blocked';

export type Recognizer = {
  available(): boolean;
  /** Trạng thái quyền micro hiện tại (không hiện hộp thoại). */
  permissionStatus(): Promise<MicPermission>;
  /** Hiện hộp thoại xin quyền micro của Android; true nếu được cấp. */
  requestPermission(): Promise<boolean>;
  start(events: RecognizerEvents): void;
  stop(): void;
};

type Subscription = { remove(): void };

/** Phần của ExpoSpeechRecognitionModule mà ta dùng (để test bằng module giả). */
export type SpeechModule = {
  isRecognitionAvailable(): boolean;
  getPermissionsAsync(): Promise<{ granted: boolean; canAskAgain?: boolean }>;
  requestPermissionsAsync(): Promise<{ granted: boolean }>;
  start(options: { lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean }): void;
  stop(): void;
  abort(): void;
  addListener(event: string, listener: (payload: any) => void): Subscription;
};

export function loadSpeechModule(): SpeechModule | null {
  try {
    // Kiểm tra native module có trong bản build trước khi nạp thư viện JS: nếu thiếu, require() của
    // expo-speech-recognition ném lỗi lúc khởi tạo và Metro báo thành lỗi nghiêm trọng (màn hình đỏ)
    // thay vì để try/catch bắt được.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo') as {
      requireOptionalNativeModule: (name: string) => unknown;
    };
    if (!requireOptionalNativeModule('ExpoSpeechRecognition')) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('expo-speech-recognition') as { ExpoSpeechRecognitionModule: SpeechModule })
      .ExpoSpeechRecognitionModule;
  } catch {
    return null;
  }
}

export const RECOGNITION_LANG = 'vi-VN';
const MAX_ALTERNATIVES = 5;

export function createRecognizer(module: SpeechModule | null = loadSpeechModule()): Recognizer | null {
  if (!module) return null;
  let subscriptions: Subscription[] = [];

  const clear = () => {
    subscriptions.forEach((s) => s.remove());
    subscriptions = [];
  };

  return {
    available: () => {
      try {
        return module.isRecognitionAvailable();
      } catch {
        return false;
      }
    },
    async permissionStatus() {
      try {
        const p = await module.getPermissionsAsync();
        if (p.granted) return 'granted';
        return p.canAskAgain === false ? 'blocked' : 'ask';
      } catch {
        return 'ask';
      }
    },
    async requestPermission() {
      try {
        return (await module.requestPermissionsAsync()).granted;
      } catch {
        return false;
      }
    },
    start(events) {
      clear();
      subscriptions = [
        module.addListener('result', (event: { isFinal: boolean; results: { transcript: string }[] }) => {
          if (!event.isFinal) return;
          const alternatives = event.results.map((r) => r.transcript).filter((t) => t.trim());
          if (alternatives.length > 0) events.onResult(alternatives);
        }),
        module.addListener('error', (event: { error: string }) => {
          events.onError(event.error);
        }),
        module.addListener('end', () => {
          clear();
          events.onEnd();
        }),
      ];
      module.start({
        lang: RECOGNITION_LANG,
        interimResults: false,
        maxAlternatives: MAX_ALTERNATIVES,
        continuous: false,
      });
    },
    stop() {
      try {
        module.abort();
      } catch {
        // đã dừng sẵn
      }
      clear();
    },
  };
}
