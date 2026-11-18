import { describe, expect, it } from 'vitest';
import { boxCorners } from '../geometry';

describe('boxCorners', () => {
  it('góc 0 cho hình chữ nhật thẳng quanh tâm', () => {
    const c = boxCorners(50, 100, 40, 60, 0);
    expect(c[0]).toEqual({ x: 30, y: 70 });
    expect(c[2]).toEqual({ x: 70, y: 130 });
  });
  it('xoay 90 độ đổi chỗ chiều rộng và chiều cao', () => {
    const c = boxCorners(0, 0, 40, 60, 90);
    const xs = c.map((p) => Math.round(p.x));
    expect(Math.max(...xs) - Math.min(...xs)).toBe(60);
  });
});
