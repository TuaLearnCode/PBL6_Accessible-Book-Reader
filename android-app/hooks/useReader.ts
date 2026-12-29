import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useProfile } from '../contexts/ProfileContext';
import { classifyTexts, isBackendConfigured, type DocumentDetail, type ReadingSession } from '../lib/api';
import { getContentCheck, saveContentCheck } from '../lib/moderation/checkedStore';
import { checkDocumentContent, contentNotice, type ContentNotice } from '../lib/moderation/contentCheck';
import { expoTts } from '../lib/reader/chunkSpeaker';
import { ReadingController, type ReaderPosition, type ReaderState } from '../lib/reader/ReadingController';
import { readerSourceFor, type ReaderSource } from '../lib/reader/sources';
import {
  applyCommand,
  parseVoiceCommand,
  pickCommand,
  pickConfirmation,
  type ReaderCommand,
} from '../lib/reader/voiceCommands';
import { announce, announceNow } from '../lib/voice/announcer';
import { HELP_TEXT, MSG } from '../lib/voice/messages';

export type ReaderPhase = 'loading' | 'processing' | 'ready' | 'failed';

const POLL_MS = 2000;
const MAX_POLL_ERRORS = 5;
const SAVE_DELAY_MS = 3000;

/** Câu hỏi trước khi đọc, theo loại tài liệu. */
export function startQuestionFor(sourceType: DocumentDetail['sourceType'] | undefined): string {
  const what = sourceType === 'pdf' ? 'File PDF' : 'Ảnh';
  return `${what} đã xử lý xong, bạn có muốn bắt đầu đọc không? Hãy nói bắt đầu.`;
}

export type { ContentNotice };

/** Quá thời gian này thì bỏ qua kiểm tra nội dung, không để người dùng chờ lâu mới được đọc. */
const CONTENT_CHECK_TIMEOUT_MS = 25_000;

const TIMED_OUT = Symbol('timeout');

/**
 * Kiểm tra nội dung văn bản đã nhận diện (ảnh chụp, ảnh thư viện, PDF). Cần Backend. Trả `{ notice }` khi kiểm tra
 * chạy xong (`notice` null = không có chữ để kiểm tra); mất mạng, ai-service chưa có model hoặc quá thời gian trả
 * null (không thông báo gì, việc đọc vẫn tiếp tục, lần mở sau kiểm tra lại).
 */
async function checkContent(
  source: ReaderSource,
  pageCount: number,
  token: string | null,
): Promise<{ notice: ContentNotice | null } | null> {
  if (!isBackendConfigured || !token) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const check = await Promise.race([
      checkDocumentContent({
        pageCount,
        getPage: (n) => source.getPage(n),
        classify: (texts) => classifyTexts(token, texts),
      }),
      new Promise<typeof TIMED_OUT>((resolve) => {
        timer = setTimeout(() => resolve(TIMED_OUT), CONTENT_CHECK_TIMEOUT_MS);
      }),
    ]);
    if (check === TIMED_OUT) return null;
    return { notice: check ? { text: contentNotice(check), unsafe: check.categories.length > 0 } : null };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Kết quả kiểm tra nội dung cho lần mở này: đã có kết quả lưu thì dùng lại; tài liệu cũ mở từ Thư viện (`skipCheck`)
 * mà chưa có kết quả thì bỏ qua, không thông báo gì; còn lại thì kiểm tra rồi lưu (chỉ khi kiểm tra chạy xong).
 */
async function contentNoticeFor(
  documentId: string,
  source: ReaderSource,
  pageCount: number,
  token: string | null,
  skipCheck: boolean,
  onChecking: () => void,
): Promise<ContentNotice | null> {
  const saved = await getContentCheck(documentId).catch(() => undefined);
  if (saved) return saved.notice;
  if (skipCheck || !isBackendConfigured || !token) return null;
  onChecking();
  const result = await checkContent(source, pageCount, token);
  if (!result) return null;
  void saveContentCheck(documentId, result.notice).catch(() => undefined);
  return result.notice;
}

export type ReaderOptions = {
  /** Lệnh "về trang chủ" (giọng nói hoặc gõ). */
  onGoHome?: () => void;
  /** Mở lại tài liệu cũ từ Thư viện: không kiểm tra nội dung nữa, vào thẳng câu hỏi bắt đầu đọc. */
  fromLibrary?: boolean;
};

/**
 * Điều phối màn đọc: chờ tài liệu xử lý xong (polling, chỉ có ý nghĩa với PDF trên Backend) → mở
 * Reading Session → tạo ReadingController → hỏi người dùng có bắt đầu đọc không (`awaitingStart`) →
 * `begin()` đọc từ vị trí đã lưu và lưu lại vị trí (có throttle).
 * Tài liệu camera-mode (id "local-...") đọc và lưu vị trí hoàn toàn trên máy.
 */
export function useReader(documentId: string, options: ReaderOptions = {}) {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const { session } = useAuth();
  const { profile } = useProfile();
  const accessToken = session?.access_token ?? null;
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;
  const speedRef = useRef(profile?.readingSpeed ?? 1);
  speedRef.current = profile?.readingSpeed ?? 1;

  const [phase, setPhase] = useState<ReaderPhase>('loading');
  const [detail, setDetail] = useState<DocumentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<ReaderState | null>(null);
  const controllerRef = useRef<ReadingController | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  /** Đã sẵn sàng nhưng chờ người dùng đồng ý ("bắt đầu") mới đọc. */
  const [awaitingStart, setAwaitingStart] = useState(false);
  const awaitingRef = useRef(false);
  const beginRef = useRef<(() => void) | null>(null);
  /** Đang kiểm tra nội dung văn bản (sau khi xử lý xong, trước khi hỏi bắt đầu đọc). */
  const [checkingContent, setCheckingContent] = useState(false);
  const [notice, setNotice] = useState<ContentNotice | null>(null);
  /** Trang sẽ đọc khi bắt đầu (vị trí đã lưu), để màn chờ hiện đúng ảnh trang. */
  const [startPage, setStartPage] = useState(1);
  /** Đã báo "Đang phân tích tài liệu" trong lần mở này (chỉ báo một lần). */
  const sawProcessingRef = useRef(false);
  const source = useMemo(() => readerSourceFor(documentId, () => tokenRef.current!), [documentId]);

  // 1) Polling trạng thái tài liệu cho tới khi xử lý xong.
  const hasToken = accessToken !== null;
  useEffect(() => {
    if (!hasToken) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let errors = 0;

    async function poll() {
      try {
        const d = await source.getDocument();
        if (cancelled) return;
        errors = 0;
        setDetail(d);
        if (d.status === 'completed' || d.status === 'partial') {
          setPhase('ready');
        } else if (d.status === 'failed') {
          setError(d.errorMessage ?? 'Hệ thống không xử lý được tài liệu này.');
          setPhase('failed');
          announce(MSG.processingFailed);
        } else {
          setPhase('processing');
          if (!sawProcessingRef.current) {
            sawProcessingRef.current = true;
            announce(MSG.analyzing);
          }
          timer = setTimeout(poll, POLL_MS);
        }
      } catch (e) {
        if (cancelled) return;
        errors++;
        if (errors >= MAX_POLL_ERRORS) {
          setError(e instanceof Error ? e.message : 'Không tải được tài liệu');
          setPhase('failed');
          announce(MSG.processingFailed);
        } else {
          timer = setTimeout(poll, POLL_MS * 2);
        }
      }
    }
    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [documentId, hasToken, source]);

  // 2) Khi sẵn sàng: mở session, tạo controller và bắt đầu đọc.
  useEffect(() => {
    if (phase !== 'ready' || !detail || controllerRef.current) return;
    let cancelled = false;
    let sessionId: string | null = null;
    let pending: ReaderPosition | null = null;
    let saveTimer: ReturnType<typeof setTimeout> | undefined;
    let controller: ReadingController | null = null;
    let lastStatus = '';
    // Thời gian đọc: cộng dồn số giây ở trạng thái 'playing', gửi kèm mỗi lần lưu vị trí.
    let playingSince: number | null = null;
    let unsentMs = 0;

    const takeSeconds = (): number => {
      const now = Date.now();
      if (playingSince !== null) {
        unsentMs += now - playingSince;
        playingSince = now;
      }
      const seconds = Math.min(3600, Math.floor(unsentMs / 1000));
      unsentMs -= seconds * 1000;
      return seconds;
    };

    const flush = (status?: 'paused' | 'completed') => {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = undefined;
      }
      const token = tokenRef.current;
      if (!sessionId || !token) return;
      const seconds = takeSeconds();
      if (!pending && !status && seconds === 0) return;
      const position = pending;
      pending = null;
      void source.updatePosition(sessionId, {
        ...(position && {
          pageNumber: position.pageNumber,
          elementId: position.elementId,
          sentenceIndex: position.sentenceIndex,
        }),
        speed: controller?.getState().rate,
        status,
        ...(seconds > 0 && { readingSecondsDelta: seconds }),
      }).catch(() => {
        // lưu vị trí là tiện ích, lỗi mạng không làm gián đoạn việc đọc; giữ lại số giây để gửi lần sau
        unsentMs += seconds * 1000;
        if (position && !pending) pending = position;
      });
    };

    (async () => {
      let saved: ReadingSession | null = null;
      try {
        saved = await source.startSession();
        sessionId = saved.id;
        sessionIdRef.current = saved.id;
      } catch {
        saved = null; // vẫn đọc được, chỉ không lưu vị trí
      }
      if (cancelled) return;

      const pageCount = detail.pageCount ?? detail.pages.length;
      controller = new ReadingController(
        {
          tts: expoTts,
          loadPage: (n) => source.getPage(n),
          summarize: (n) => source.summarize(n),
          onPosition: (p) => {
            pending = p;
            if (!saveTimer) saveTimer = setTimeout(() => flush(), SAVE_DELAY_MS);
          },
          notify: announce,
          onChange: (s) => {
            setState(s);
            if (s.status === lastStatus) return; // chỉ lưu khi đổi trạng thái, tránh gọi API thừa
            if (s.status === 'playing' && playingSince === null) playingSince = Date.now();
            if (s.status !== 'playing' && playingSince !== null) {
              unsentMs += Date.now() - playingSince;
              playingSince = null;
            }
            lastStatus = s.status;
            if (s.status === 'paused') flush('paused');
            if (s.status === 'finished') flush('completed');
          },
        },
        pageCount,
        saved?.position?.speed ?? speedRef.current,
      );
      controllerRef.current = controller;
      const position = {
        pageNumber: saved?.position?.pageNumber ?? 1,
        elementId: saved?.position?.elementId ?? null,
        sentenceIndex: saved?.position?.sentenceIndex ?? 0,
      };
      // Chưa đọc ngay: hỏi người dùng trước (màn hình đọc câu hỏi và nghe "bắt đầu").
      let started = false;
      beginRef.current = () => {
        if (started || cancelled || !controller) return;
        started = true;
        awaitingRef.current = false;
        setAwaitingStart(false);
        // Đọc tiếp từ vị trí đã lưu, báo "Đang đọc trang N."
        void controller.start(position, { announcePage: true });
      };
      // Văn bản đã nhận diện xong: kiểm tra nội dung rồi báo "an toàn" hoặc loại nội dung trước khi hỏi bắt đầu đọc.
      // Tài liệu cũ mở từ Thư viện không kiểm tra lại, kể cả lần mở đầu tiên. Riêng tài liệu còn đang xử lý lúc mở
      // (vừa tải lên rồi thoát ra) là tài liệu mới nên vẫn kiểm tra.
      const skipCheck = Boolean(optionsRef.current.fromLibrary) && !sawProcessingRef.current;
      const found = await contentNoticeFor(documentId, source, pageCount, tokenRef.current, skipCheck, () => {
        if (cancelled) return;
        setCheckingContent(true);
        announce(MSG.checkingContent);
      });
      if (cancelled) return;
      setCheckingContent(false);
      awaitingRef.current = true;
      setStartPage(position.pageNumber);
      setNotice(found);
      setAwaitingStart(true);
    })();

    return () => {
      cancelled = true;
      beginRef.current = null;
      awaitingRef.current = false;
      flush('paused');
      controller?.dispose();
      controllerRef.current = null;
      sessionIdRef.current = null;
    };
  }, [phase, detail, documentId, source]);

  /** Thực thi một lệnh đã hiểu (từ giọng nói hoặc gõ) và ghi lịch sử lệnh. */
  const execute = useCallback((command: ReaderCommand | null, text: string): boolean => {
    const controller = controllerRef.current;
    const token = tokenRef.current;
    const sessionId = sessionIdRef.current;
    // Lịch sử lệnh là tiện ích: lỗi mạng bị bỏ qua.
    if (token && sessionId && text.trim()) {
      void source.logCommand(sessionId, {
        command: command?.type ?? 'unknown',
        recognizedText: text.trim(),
        success: command !== null,
      }).catch(() => undefined);
    }
    if (!command) {
      announce(MSG.notUnderstood);
      return false;
    }
    if (command.type === 'goHome') {
      controller?.pause(true);
      optionsRef.current.onGoHome?.();
      return true;
    }
    if (!controller) return false;
    if (command.type === 'help') {
      controller.pause(true);
      announceNow(HELP_TEXT);
      return true;
    }
    if (awaitingRef.current) {
      // Chưa bắt đầu: "đọc/tiếp tục/bắt đầu" thì bắt đầu; lệnh khác cần bắt đầu đọc trước.
      if (command.type === 'play') beginRef.current?.();
      else announce(MSG.startDeclined);
      return true;
    }
    applyCommand(controller, command);
    return true;
  }, [source]);

  /** Bắt đầu đọc (nút "Bắt đầu đọc" hoặc trả lời "bắt đầu"). */
  const begin = useCallback(() => beginRef.current?.(), []);

  /** Lệnh dạng chữ ("trang sau", "đọc công thức"…). Trả false nếu không hiểu lệnh. */
  const runCommand = useCallback((text: string): boolean => execute(parseVoiceCommand(text), text), [execute]);

  /**
   * Lệnh từ SpeechRecognizer: thử lần lượt các cách nghe cho tới khi hiểu được. Khi đang chờ bắt đầu,
   * hiểu thêm câu trả lời có/không. Trả false nếu không hiểu (màn hình có thể hỏi lại).
   */
  const handleSpoken = useCallback((alternatives: string[]): boolean => {
    if (awaitingRef.current) {
      const answer = pickConfirmation(alternatives);
      if (answer === 'yes') {
        beginRef.current?.();
        return true;
      }
      if (answer === 'no') {
        announce(MSG.startDeclined);
        return true;
      }
      const picked = pickCommand(alternatives);
      return picked ? execute(picked.command, picked.text) : false;
    }
    const picked = pickCommand(alternatives);
    return execute(picked?.command ?? null, picked?.text ?? alternatives[0] ?? '');
  }, [execute]);

  return {
    phase,
    detail,
    error,
    state,
    controller: controllerRef,
    runCommand,
    handleSpoken,
    awaitingStart,
    begin,
    checkingContent,
    contentNotice: notice,
    startPage,
    // Thông báo nằm trong câu hỏi vì micro đọc câu dẫn sẽ ngắt mọi giọng đang đọc.
    startQuestion: [notice?.text, startQuestionFor(detail?.sourceType)].filter(Boolean).join(' '),
  };
}
