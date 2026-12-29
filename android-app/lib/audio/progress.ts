/** Vị trí nghe dở. Thuần (không phụ thuộc expo/Supabase) để test. */
import type { Chapter } from './catalog';

export type Progress = {
  chapterId: string;
  positionSeconds: number;
  completed: boolean;
  /** ISO 8601. */
  updatedAt: string;
};

/** Còn dưới mốc này tới cuối chương thì coi như đã nghe xong. */
const DONE_MARGIN_SECONDS = 5;

export function isCompleted(position: number, duration: number): boolean {
  return duration > 0 && position >= duration - DONE_MARGIN_SECONDS;
}

/** Giây bắt đầu khi mở một chương: tiếp chỗ đang dở, đã nghe xong thì từ đầu. */
export function startPosition(chapterId: string, rows: Progress[]): number {
  const row = rows.find((r) => r.chapterId === chapterId);
  return row && !row.completed ? row.positionSeconds : 0;
}

/** Chương và giây để nghe tiếp: theo lần nghe mới nhất; chương đó đã xong thì sang chương sau. */
export function resumePoint(chapters: Chapter[], rows: Progress[]): { index: number; position: number } {
  let latest: Progress | undefined;
  let index = 0;
  for (const row of rows) {
    const i = chapters.findIndex((c) => c.id === row.chapterId);
    if (i < 0 || (latest && Date.parse(row.updatedAt) <= Date.parse(latest.updatedAt))) continue;
    latest = row;
    index = i;
  }
  if (!latest) return { index: 0, position: 0 };
  if (latest.completed) index = index + 1 < chapters.length ? index + 1 : 0;
  return { index, position: startPosition(chapters[index]?.id ?? '', rows) };
}

/** 75 → "1:15", 3725 → "1:02:05". */
export function formatTime(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return h > 0 ? `${h}:${two(m)}:${two(total % 60)}` : `${m}:${two(total % 60)}`;
}
