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
  it('EMA hội tụ dần về vị trí mới thay vì nhảy', () => {
    const s = createStabilizer(0.5);
    const a: FrameMetrics = { quad: rect(0.1, 0.1, 0.9, 0.9), ...base };
    const b: FrameMetrics = { quad: rect(0.14, 0.14, 0.94, 0.94), ...base };
    s.smoothMetrics(a);
    const once = s.smoothMetrics(b).quad![0].x;
    expect(once).toBeGreaterThan(0.1);
    expect(once).toBeLessThan(0.14);
    let last = once;
    for (let i = 0; i < 10; i += 1) last = s.smoothMetrics(b).quad![0].x;
    expect(last).toBeCloseTo(0.14, 2);
  });

  it('trang nhảy xa thì bắt đầu lại, không kéo từ vị trí cũ', () => {
    const s = createStabilizer(0.4);
    s.smoothMetrics({ quad: rect(0.05, 0.05, 0.45, 0.45), ...base });
    const far = rect(0.55, 0.55, 0.95, 0.95);
    expect(s.smoothMetrics({ quad: far, ...base }).quad![0].x).toBeCloseTo(0.55, 5);
  });

  it('mất trang vài khung vẫn giữ trang cũ, mất lâu mới là NO_PAGE', () => {
    const s = createStabilizer(0.4);
    const good: FrameMetrics = { quad: rect(0.1, 0.1, 0.9, 0.9), ...base };
    s.smoothMetrics(good);
    expect(s.smoothMetrics({ quad: null, ...base }).quad).not.toBeNull();
    expect(s.smoothMetrics({ quad: null, ...base }).quad).not.toBeNull();
    expect(s.smoothMetrics({ quad: null, ...base }).quad).toBeNull();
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
