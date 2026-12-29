import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { Chapter } from '../lib/audio/catalog';
import { saveProgress } from '../lib/audio/library';
import { isCompleted, startPosition, type Progress } from '../lib/audio/progress';
import { announce, announceNow } from '../lib/voice/announcer';

export const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
export const SEEK_SECONDS = 15;
const SAVE_EVERY_MS = 10_000;
const LOAD_TIMEOUT_MS = 20_000;
const PLAY_ERROR = 'Không phát được chương này. Hãy kiểm tra mạng rồi bấm Thử lại.';

/**
 * Phát các chương của một cuốn sách: nghe tiếp đúng chỗ, lưu lịch sử, tự sang chương kế, báo lỗi.
 * `initialRows` là lịch sử đã tải từ Supabase.
 */
export function useBookPlayer(bookId: string, chapters: Chapter[], initialRows: Progress[]) {
  const player = useAudioPlayer(null, { updateInterval: 500 });
  const status = useAudioPlayerStatus(player);
  const [index, setIndex] = useState<number | null>(null);
  const [rows, setRows] = useState<Progress[]>(initialRows);
  const [speed, setSpeed] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const rowsRef = useRef(rows);
  const indexRef = useRef(index);
  const speedRef = useRef(speed);
  /** Vị trí cần tới của chương đang nạp. */
  const targetRef = useRef(0);
  /** Chỉ lưu khi chương đã nạp và đã tới vị trí cũ, để không ghi đè bằng 0. */
  const readyRef = useRef(false);
  const lastRef = useRef({ position: 0, duration: 0 });

  useEffect(() => setRows(initialRows), [initialRows]);
  rowsRef.current = rows;

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
  }, []);

  /** Player đã bị giải phóng khi màn đóng thì truy cập sẽ ném lỗi. */
  const safely = useCallback((action: () => void) => {
    try {
      action();
    } catch {
      // màn đã đóng
    }
  }, []);

  const isReady = useCallback((): boolean => {
    if (!readyRef.current) {
      safely(() => {
        readyRef.current = player.isLoaded && player.duration > 0 && player.currentTime >= targetRef.current - 1;
      });
    }
    return readyRef.current;
  }, [player, safely]);

  const persist = useCallback(
    (finished = false) => {
      const chapter = indexRef.current === null ? undefined : chapters[indexRef.current];
      if (!chapter || !isReady()) return;
      safely(() => {
        lastRef.current = { position: player.currentTime, duration: player.duration };
      });
      const { position, duration } = lastRef.current;
      const row: Progress = {
        chapterId: chapter.id,
        positionSeconds: position,
        completed: finished || isCompleted(position, duration),
        updatedAt: new Date().toISOString(),
      };
      rowsRef.current = [...rowsRef.current.filter((r) => r.chapterId !== chapter.id), row];
      setRows(rowsRef.current);
      void saveProgress(bookId, row);
    },
    [bookId, chapters, isReady, player, safely],
  );

  const load = useCallback(
    (next: number, position: number, autoplay: boolean) => {
      const chapter = chapters[next];
      if (!chapter) return;
      readyRef.current = false;
      targetRef.current = position;
      lastRef.current = { position, duration: 0 };
      indexRef.current = next;
      setIndex(next);
      setError(null);
      setAttempt((n) => n + 1);
      player.replace({ uri: chapter.url });
      if (position > 0) void player.seekTo(position).catch(() => undefined);
      player.setPlaybackRate(speedRef.current);
      if (autoplay) {
        Speech.stop();
        player.play();
      } else player.pause();
    },
    [chapters, player],
  );

  /** Chuyển chương (nút bấm, danh sách): lưu chỗ đang nghe rồi phát chương mới. */
  const select = useCallback(
    (next: number) => {
      const chapter = chapters[next];
      if (!chapter) return;
      persist();
      load(next, startPosition(chapter.id, rowsRef.current), true);
    },
    [chapters, load, persist],
  );

  const fail = useCallback(() => {
    safely(() => player.pause());
    setError(PLAY_ERROR);
    announceNow(PLAY_ERROR);
  }, [player, safely]);

  const retry = useCallback(() => {
    if (indexRef.current !== null) load(indexRef.current, lastRef.current.position, true);
  }, [load]);

  const play = useCallback(() => {
    Speech.stop();
    if (error) {
      retry();
      return;
    }
    // Đã ở cuối (vừa nghe hết sách): phát lại chương từ đầu.
    if (player.duration > 0 && player.currentTime >= player.duration - 0.5) void player.seekTo(0).catch(() => undefined);
    player.play();
  }, [error, player, retry]);

  const pause = useCallback(() => {
    safely(() => player.pause());
    persist();
  }, [persist, player, safely]);

  const seekBy = useCallback(
    (seconds: number) => {
      const end = player.duration > 0 ? player.duration : Number.MAX_SAFE_INTEGER;
      const target = Math.min(end, Math.max(0, player.currentTime + seconds));
      void player.seekTo(target).then(() => persist(), () => undefined);
    },
    [persist, player],
  );

  const cycleSpeed = useCallback(() => {
    const next = SPEEDS[(SPEEDS.indexOf(speedRef.current) + 1) % SPEEDS.length];
    speedRef.current = next;
    setSpeed(next);
    player.setPlaybackRate(next);
  }, [player]);

  // Giữ vị trí mới nhất, phòng khi player đã đóng lúc cần lưu.
  useEffect(() => {
    if (!isReady()) return;
    safely(() => {
      lastRef.current = { position: player.currentTime, duration: player.duration };
    });
  }, [status.currentTime, isReady, player, safely]);

  useEffect(() => {
    if (status.error) fail();
  }, [status.error, fail]);

  // Chờ quá lâu mà chưa nạp được (mất mạng, link hỏng không báo lỗi).
  const waiting = index !== null && !error && (!status.isLoaded || status.isBuffering);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(fail, LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [waiting, attempt, fail]);

  // Hết chương: đánh dấu đã nghe xong và tự phát chương kế.
  useEffect(() => {
    if (!status.didJustFinish || indexRef.current === null || !isReady()) return;
    persist(true);
    const next = indexRef.current + 1;
    readyRef.current = false;
    if (next < chapters.length) {
      load(next, 0, true);
    } else {
      player.pause();
      announce('Đã nghe hết sách.');
    }
  }, [status.didJustFinish]);

  // Lưu định kỳ khi đang phát, và ngay khi dừng (nút, lệnh nói, cuộc gọi đến…).
  const wasPlayingRef = useRef(false);
  useEffect(() => {
    if (!status.playing) {
      if (wasPlayingRef.current && !status.didJustFinish) persist();
      wasPlayingRef.current = false;
      return;
    }
    wasPlayingRef.current = true;
    const timer = setInterval(() => persist(), SAVE_EVERY_MS);
    return () => clearInterval(timer);
  }, [status.playing, persist]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') pause();
    });
    return () => sub.remove();
  }, [pause]);

  return { status, index, rows, speed, error, load, select, play, pause, retry, seekBy, cycleSpeed };
}
