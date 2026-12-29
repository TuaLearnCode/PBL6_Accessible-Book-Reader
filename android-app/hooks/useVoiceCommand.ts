import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { announce, speakAndWait } from '../lib/voice/announcer';
import { MSG, speechErrorMessage } from '../lib/voice/messages';
import { createRecognizer, type MicPermission, type Recognizer } from '../lib/voice/recognizer';

/**
 * Android trả lời yêu cầu quyền nhanh hơn mốc này thì đã không hiện hộp thoại (quyền bị chặn); có hộp thoại thì
 * người dùng phải đọc và bấm nên luôn lâu hơn.
 */
const DIALOG_MIN_MS = 400;

type Options = {
  /** Gọi khi nhận được câu lệnh (các cách nghe, tốt nhất trước). */
  onTranscripts: (alternatives: string[]) => void;
  /** Gọi ngay khi bấm Nói lệnh (trước mọi bước khác) để dừng đọc tại vị trí hiện tại. */
  beforeListen?: () => void;
  /**
   * Gọi khi phiên nghe kết thúc mà không nhận được câu nào (mã lỗi của SpeechRecognizer, hoặc null khi
   * micro tự đóng). Trả true nếu đã tự xử lý (khi đó hook không đọc thông báo lỗi mặc định).
   */
  onNoResult?: (code: string | null) => boolean | void;
};

/**
 * Người dùng nói → SpeechRecognizer → text → (onTranscripts) xác định command → thực hiện hành động.
 * `toggle` dành cho nút Nói lệnh (chạm lần nữa khi đang nghe sẽ huỷ); `listen(prompt)` đọc câu dẫn rồi
 * mở micro (dùng cho câu hỏi "bạn có muốn bắt đầu đọc không?").
 */
export function useVoiceCommand(options: Options) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const recognizerRef = useRef<Recognizer | null | undefined>(undefined);
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const listeningRef = useRef(false);
  /** Tăng mỗi lần nghe mới hoặc huỷ: lần nghe cũ đang chờ đọc xong câu dẫn thì bỏ, không mở micro nữa. */
  const generationRef = useRef(0);
  /**
   * Chưa có quyền micro (giống màn "Cần quyền camera" của màn quét): 'ask' = còn hỏi được (nút Cấp quyền micro hiện
   * hộp thoại Android), 'blocked' = bị chặn (nút Mở cài đặt). null = không cần hiện màn xin quyền.
   */
  const [micNeeded, setMicNeeded] = useState<Exclude<MicPermission, 'granted'> | null>(null);
  const micNeededRef = useRef(micNeeded);
  micNeededRef.current = micNeeded;
  /** Câu dẫn của lần nghe bị chặn vì thiếu quyền: cấp quyền xong thì nghe tiếp với câu này. */
  const pendingPromptRef = useRef<string>(MSG.listening);
  /** Đang chờ hộp thoại xin quyền của Android (app tạm rời tiền cảnh lúc hộp thoại hiện). */
  const askingRef = useRef(false);

  const setActive = useCallback((value: boolean) => {
    listeningRef.current = value;
    setListening(value);
  }, []);

  const getRecognizer = useCallback((): Recognizer | null => {
    if (recognizerRef.current === undefined) recognizerRef.current = createRecognizer();
    return recognizerRef.current;
  }, []);

  /** Thiết bị có dùng được nhận dạng giọng nói không (module native + dịch vụ của Google). */
  const isAvailable = useCallback((): boolean => {
    const recognizer = getRecognizer();
    return Boolean(recognizer && recognizer.available());
  }, [getRecognizer]);

  /**
   * Hiện hộp thoại xin quyền micro của Android (Cho phép / Không cho phép), như cách màn quét xin quyền camera.
   * Không tin trạng thái "bị chặn" đã lưu: luôn thử hỏi Android trước. Android trả lời gần như tức thì (không hiện
   * hộp thoại) nghĩa là quyền đã bị chặn thật - chỉ khi đó mới cần vào Cài đặt.
   */
  const askAndroid = useCallback(async (recognizer: Recognizer): Promise<MicPermission> => {
    askingRef.current = true;
    const started = Date.now();
    try {
      if (await recognizer.requestPermission()) return 'granted';
      const now = await recognizer.permissionStatus();
      if (now === 'granted') return 'granted';
      const dialogShown = Date.now() - started > DIALOG_MIN_MS;
      return dialogShown && now !== 'blocked' ? 'ask' : 'blocked';
    } finally {
      askingRef.current = false;
    }
  }, []);

  const listen = useCallback(async (prompt: string = MSG.listening) => {
    // Dừng đọc trước mọi bước kiểm tra để giọng đọc tắt ngay khi bấm.
    optionsRef.current.beforeListen?.();
    Speech.stop();
    if (listeningRef.current) return;
    const generation = ++generationRef.current;
    const cancelled = () => generationRef.current !== generation;
    const recognizer = getRecognizer();
    if (!recognizer) {
      announce(MSG.recognizerMissing);
      return;
    }
    // Chưa có quyền micro: hiện ngay hộp thoại Android "Cho phép" (như camera). Từ chối thì hiện màn "Cần quyền micro"
    // với nút Cấp quyền micro (hỏi lại) hoặc Mở cài đặt (khi Android đã chặn, không hiện hộp thoại nữa).
    if ((await recognizer.permissionStatus()) !== 'granted') {
      pendingPromptRef.current = prompt;
      const result = await askAndroid(recognizer);
      if (cancelled()) return;
      if (result !== 'granted') {
        setMicNeeded(result);
        announce(result === 'blocked' ? MSG.micBlocked : MSG.micDenied);
        return;
      }
      setMicNeeded(null);
    }
    if (!recognizer.available()) {
      announce(MSG.recognizerMissing);
      return;
    }
    setHeard(null);
    // Đọc câu dẫn xong mới mở micro để không thu lại giọng của chính app.
    await speakAndWait(prompt, Math.max(4000, prompt.length * 120));
    if (cancelled()) return;
    setActive(true);
    let gotResult = false;
    recognizer.start({
      onResult: (alternatives) => {
        gotResult = true;
        // Kết quả cuối (continuous: false) đến trước sự kiện 'end': coi phiên nghe đã xong ngay, để onTranscripts hỏi
        // lại được bằng listen() (đang "listening" thì listen() bỏ qua). Phiên mới chỉ mở micro sau khi đọc xong câu dẫn.
        setActive(false);
        setHeard(alternatives[0] ?? null);
        optionsRef.current.onTranscripts(alternatives);
      },
      onError: (code) => {
        setActive(false);
        if (gotResult) return;
        gotResult = true; // không báo lần hai ở onEnd
        if (optionsRef.current.onNoResult?.(code) === true) return;
        const message = speechErrorMessage(code);
        if (message) announce(message);
      },
      onEnd: () => {
        setActive(false);
        if (!gotResult) optionsRef.current.onNoResult?.(null);
      },
    });
  }, [askAndroid, getRecognizer, setActive]);

  const toggle = useCallback(async () => {
    if (listeningRef.current) {
      getRecognizer()?.stop();
      setActive(false);
      return;
    }
    await listen();
  }, [getRecognizer, listen, setActive]);

  /** Huỷ hẳn việc nghe (kể cả đang đọc câu dẫn), dùng khi rời màn hình. */
  const cancel = useCallback(() => {
    generationRef.current += 1;
    recognizerRef.current?.stop();
    setActive(false);
    setMicNeeded(null);
  }, [setActive]);

  /**
   * Nút chính của màn xin quyền: luôn thử hộp thoại "Cho phép" của Android trước; chỉ khi Android không hiện hộp thoại
   * (đã chặn) mới mở Cài đặt của ứng dụng.
   */
  const requestMic = useCallback(async () => {
    const recognizer = getRecognizer();
    if (!recognizer) return;
    Speech.stop();
    const result = await askAndroid(recognizer);
    if (result === 'granted') {
      setMicNeeded(null);
      void listen(pendingPromptRef.current);
      return;
    }
    if (result === 'blocked' && micNeededRef.current === 'blocked') {
      void Linking.openSettings().catch(() => undefined);
      return;
    }
    setMicNeeded(result);
    announce(result === 'blocked' ? MSG.micBlocked : MSG.micDenied);
  }, [askAndroid, getRecognizer, listen]);

  /** Bỏ qua màn xin quyền: dùng các nút bấm thay lệnh giọng nói. */
  const dismissMic = useCallback(() => {
    Speech.stop();
    setMicNeeded(null);
  }, []);

  // Quay lại app (sau khi bật quyền trong Cài đặt): đã có quyền thì đóng màn xin quyền và nghe lệnh ngay.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      // Bỏ qua lúc quay lại từ hộp thoại xin quyền (askAndroid tự xử lý kết quả).
      if (state !== 'active' || !micNeededRef.current || askingRef.current) return;
      void getRecognizer()?.permissionStatus().then((now) => {
        if (now === 'granted') {
          setMicNeeded(null);
          void listen(pendingPromptRef.current);
        } else {
          setMicNeeded(now);
        }
      });
    });
    return () => sub.remove();
  }, [getRecognizer, listen]);

  useEffect(() => () => recognizerRef.current?.stop(), []);

  return { listening, heard, toggle, listen, isAvailable, micNeeded, requestMic, dismissMic, cancel };
}
