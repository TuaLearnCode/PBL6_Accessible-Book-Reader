import { describe, expect, it } from 'vitest';
import {
  angleDiff,
  detectFromPrepared,
  isConvex,
  mergeSegments,
  orderClockwise,
  polygonArea,
  type Prepared,
  type Pt,
  type Segment,
} from '../docdetect/core';
import { DEFAULT_PARAMS } from '../docdetect/params';

const W = 144;
const H = 256;

/** Ảnh sáng `page` trên nền `bg` với một hình chữ nhật trang, kèm gradient Sobel/8 tính bằng JS. */
function scene(rect: { x0: number; y0: number; x1: number; y1: number }, bg: number, page: number): Prepared {
  const lum = new Float32Array(W * H);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      lum[y * W + x] = x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1 ? page : bg;
    }
  }
  const gx = new Float32Array(W * H);
  const gy = new Float32Array(W * H);
  const at = (x: number, y: number) => lum[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      gx[y * W + x] = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)
        - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) / 8;
      gy[y * W + x] = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)
        - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) / 8;
    }
  }
  const { x0, y0, x1, y1 } = rect;
  // Mỗi cạnh bị ngắt thành hai đoạn có khe hở, như đường viền Canny thật.
  const mid = (a: number, b: number) => Math.round((a + b) / 2);
  const segments: Segment[] = [
    [x0, y0, mid(x0, x1) - 4, y0], [mid(x0, x1) + 4, y0, x1, y0],
    [x1, y0, x1, mid(y0, y1) - 4], [x1, mid(y0, y1) + 4, x1, y1],
    [x1, y1, mid(x0, x1) + 4, y1], [mid(x0, x1) - 4, y1, x0, y1],
    [x0, y1, x0, mid(y0, y1) + 4], [x0, mid(y0, y1) - 4, x0, y0],
  ];
  return { w: W, h: H, gx, gy, lum, segments, regions: [] };
}

describe('hình học', () => {
  it('orderClockwise bắt đầu từ trên-trái và đi theo chiều kim đồng hồ', () => {
    const q = orderClockwise([{ x: 90, y: 90 }, { x: 10, y: 10 }, { x: 10, y: 90 }, { x: 90, y: 10 }]);
    expect(q).toEqual([{ x: 10, y: 10 }, { x: 90, y: 10 }, { x: 90, y: 90 }, { x: 10, y: 90 }]);
  });
  it('isConvex, polygonArea, angleDiff', () => {
    const sq: Pt[] = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    expect(isConvex(sq)).toBe(true);
    expect(isConvex([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 10 }])).toBe(false);
    expect(polygonArea(sq)).toBe(100);
    expect(angleDiff(0.01, Math.PI - 0.01)).toBeCloseTo(0.02, 5);
  });
});

describe('mergeSegments', () => {
  it('gộp các đoạn thẳng hàng, có khe hở, thành một đường', () => {
    const lines = mergeSegments([[10, 50, 60, 50], [70, 50, 130, 50]], W, H, DEFAULT_PARAMS);
    expect(lines).toHaveLength(1);
    expect(lines[0].covered).toBeGreaterThan(105);
  });
  it('bỏ đoạn quá ngắn', () => {
    expect(mergeSegments([[10, 50, 12, 50]], W, H, DEFAULT_PARAMS)).toHaveLength(0);
  });
});

describe('detectFromPrepared', () => {
  const rect = { x0: 20, y0: 40, x1: 124, y1: 220 };

  it('tìm đúng 4 góc trang sáng trên nền tối', () => {
    const r = detectFromPrepared(scene(rect, 60, 220));
    expect(r.found).toBe(true);
    expect(r.method).toBe('lines');
    const q = r.quad!;
    const expected = [
      [rect.x0 / W, rect.y0 / H], [rect.x1 / W, rect.y0 / H], [rect.x1 / W, rect.y1 / H], [rect.x0 / W, rect.y1 / H],
    ];
    q.forEach((p, i) => {
      expect(Math.abs(p.x - expected[i][0])).toBeLessThan(0.03);
      expect(Math.abs(p.y - expected[i][1])).toBeLessThan(0.03);
    });
    expect(r.confidence).toBeGreaterThan(0.5);
  });

  it('vẫn tìm được trang trên nền sáng tương phản thấp', () => {
    const r = detectFromPrepared(scene(rect, 200, 235));
    expect(r.found).toBe(true);
  });

  it('không báo trang khi không có đường nào', () => {
    const prep = scene(rect, 120, 120);
    prep.segments = [];
    const r = detectFromPrepared(prep);
    expect(r.found).toBe(false);
    expect(r.quad).toBeNull();
  });

  it('không chọn tứ giác nằm ở vùng không có biên', () => {
    const prep = scene(rect, 60, 220);
    // Đường giả cắt qua vùng nền phẳng: không có biên thật nên điểm thấp.
    prep.segments = [[5, 10, 135, 10], [5, 30, 135, 30], [5, 200, 135, 200], [5, 240, 135, 240]];
    const r = detectFromPrepared(prep);
    expect(r.found).toBe(false);
  });
});
