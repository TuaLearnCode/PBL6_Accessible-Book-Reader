import { describe, expect, it } from 'vitest';
import type { Chapter } from '../catalog';
import { formatTime, isCompleted, resumePoint, startPosition, type Progress } from '../progress';

const chapters: Chapter[] = [1, 2, 3].map((n) => ({ id: `c${n}`, number: n, title: `Phần ${n}`, url: `u${n}` }));
const row = (chapterId: string, positionSeconds: number, updatedAt: string, completed = false): Progress => ({
  chapterId, positionSeconds, completed, updatedAt,
});

describe('resumePoint', () => {
  it('chưa nghe thì từ đầu', () => expect(resumePoint(chapters, [])).toEqual({ index: 0, position: 0 }));
  it('theo lần nghe mới nhất', () => {
    const rows = [row('c3', 10, '2026-01-01T00:00:00Z'), row('c2', 42, '2026-02-01T00:00:00+00:00')];
    expect(resumePoint(chapters, rows)).toEqual({ index: 1, position: 42 });
  });
  it('chương mới nhất đã xong thì sang chương sau, hết sách thì về đầu', () => {
    expect(resumePoint(chapters, [row('c1', 90, '2026-01-01T00:00:00Z', true)])).toEqual({ index: 1, position: 0 });
    expect(resumePoint(chapters, [row('c3', 90, '2026-01-01T00:00:00Z', true)])).toEqual({ index: 0, position: 0 });
  });
  it('bỏ qua dòng của chương không còn', () => {
    expect(resumePoint(chapters, [row('cũ', 5, '2026-01-01T00:00:00Z')])).toEqual({ index: 0, position: 0 });
  });
});

describe('tiện ích', () => {
  it('startPosition', () => {
    expect(startPosition('c1', [row('c1', 30, '', false)])).toBe(30);
    expect(startPosition('c1', [row('c1', 30, '', true)])).toBe(0);
  });
  it('isCompleted', () => {
    expect(isCompleted(97, 100)).toBe(true);
    expect(isCompleted(50, 100)).toBe(false);
    expect(isCompleted(0, 0)).toBe(false);
  });
  it('formatTime', () => {
    expect(formatTime(75)).toBe('1:15');
    expect(formatTime(3725)).toBe('1:02:05');
    expect(formatTime(NaN)).toBe('0:00');
  });
});
