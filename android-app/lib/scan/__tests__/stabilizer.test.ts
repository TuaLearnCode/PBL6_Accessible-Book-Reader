import { describe, expect, it } from 'vitest';
import { computeGeometry, evaluateQuality, perspectiveSkew, tiltDegrees } from '../quality';
import { createStabilizer } from '../stabilizer';
import type { FrameMetrics, Quad } from '../types';

function rect(x0: number, y0: number, x1: number, y1: number): Quad {
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
}

/** Xoay hình chữ nhật quanh tâm (0.5, 0.5) trong hệ toạ độ có aspect = 1. */
function rotated(deg: number): Quad {
  const r = (deg * Math.PI) / 180;
  const pts = [[-0.36, -0.36], [0.36, -0.36], [0.36, 0.36], [-0.36, 0.36]].map(([x, y]) => ({
    x: 0.5 + x * Math.cos(r) - y * Math.sin(r),
    y: 0.5 + x * Math.sin(r) + y * Math.cos(r),
  }));
  return pts as Quad;
}

const base = { brightness: 150, sharpness: 300 };

describe('perspectiveSkew', () => {
  it('hình chữ nhật có skew bằng 0', () => {
    expect(perspectiveSkew(rect(0.1, 0.1, 0.9, 0.9), 1)).toBeCloseTo(0, 5);
  });
  it('hình thang (chụp xiên) có skew lớn', () => {
    const trapezoid: Quad = [{ x: 0.25, y: 0.1 }, { x: 0.75, y: 0.1 }, { x: 0.95, y: 0.9 }, { x: 0.05, y: 0.9 }];
    expect(perspectiveSkew(trapezoid, 1)).toBeGreaterThan(0.3);
  });
  it('trang chỉ xoay trong mặt phẳng: TILT chứ không phải PERSPECTIVE', () => {
    const quad = rotated(25);
    expect(tiltDegrees(quad, 1)).toBeGreaterThan(20);
    expect(perspectiveSkew(quad, 1)).toBeCloseTo(0, 5);
    expect(evaluateQuality({ quad, ...base }, 1).state).toBe('TILT');
  });
  it('trang thẳng nhưng méo mạnh: PERSPECTIVE chứ không phải TILT', () => {
    const quad: Quad = [{ x: 0.2, y: 0.1 }, { x: 0.8, y: 0.1 }, { x: 0.98, y: 0.9 }, { x: 0.02, y: 0.9 }];
    expect(tiltDegrees(quad, 1)).toBeCloseTo(0, 5);
    expect(evaluateQuality({ quad, ...base }, 1).state).toBe('PERSPECTIVE');
  });
});

describe('computeGeometry', () => {
  it('coverage và độ lệch tâm theo tỷ lệ khung', () => {
    const g = computeGeometry(rect(0.3, 0.2, 0.9, 0.8), 1);
    expect(g.coverage).toBeCloseTo(0.36, 5);
    expect(g.offsetX).toBeCloseTo(0.1, 5);
    expect(g.offsetY).toBeCloseTo(0, 5);
  });
});

describe('stabilizer', () => {
  it('EMA làm mượt độ sáng/độ nét, giữ nguyên khung đã được Tracker lọc', () => {
    const s = createStabilizer(0.5);
    const quad = rect(0.1, 0.1, 0.9, 0.9);
    s.smoothMetrics({ quad, brightness: 100, sharpness: 200 });
    const next = s.smoothMetrics({ quad: rect(0.2, 0.2, 0.8, 0.8), brightness: 200, sharpness: 400 });
    expect(next.brightness).toBeCloseTo(150, 5);
    expect(next.sharpness).toBeCloseTo(300, 5);
    expect(next.quad![0].x).toBeCloseTo(0.2, 5);
  });

  it('hysteresis: trạng thái nhấp nháy một khung không đổi kết quả', () => {
    const s = createStabilizer();
    for (let i = 0; i < 3; i += 1) s.settle({ state: 'READY' });
    expect(s.settle({ state: 'READY' }).state).toBe('READY');
    expect(s.settle({ state: 'BLUR' }).state).toBe('READY');
    expect(s.settle({ state: 'READY' }).state).toBe('READY');
    expect(s.settle({ state: 'BLUR' }).state).toBe('READY');
    expect(s.settle({ state: 'BLUR' }).state).toBe('READY');
    expect(s.settle({ state: 'BLUR' }).state).toBe('BLUR');
  });
});
