import { describe, expect, it } from 'vitest';
import { formatReadingTime } from '../format';

describe('formatReadingTime', () => {
  it.each([
    [0, 'dưới 1 phút'],
    [59, 'dưới 1 phút'],
    [60, '1 phút'],
    [1500, '25 phút'],
    [3600, '1 giờ'],
    [5400, '1 giờ 30 phút'],
    [Number.NaN, 'dưới 1 phút'],
  ])('%s giây', (seconds, expected) => {
    expect(formatReadingTime(seconds)).toBe(expected);
  });
});
