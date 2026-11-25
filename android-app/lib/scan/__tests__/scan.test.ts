import { describe, expect, it, vi } from 'vitest';
import { createAutoCapture } from '../autoCapture';
import { downsampleRgba, pageBrightness } from '../frame';
import { evaluateQuality } from '../quality';
import type { FrameMetrics, Quad } from '../types';
import { createVoiceGuide, messageFor } from '../voiceGuide';

function rect(x0: number, y0: number, x1: number, y1: number): Quad {
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
}

const good: FrameMetrics = { quad: rect(0.1, 0.1, 0.9, 0.9), brightness: 150, sharpness: 300 };

describe('evaluateQuality', () => {
  it('READY khi mọi điều kiện đạt', () => {
    expect(evaluateQuality(good).state).toBe('READY');
  });
  it('NO_PAGE khi không có trang', () => {
    expect(evaluateQuality({ ...good, quad: null }).state).toBe('NO_PAGE');
  });
  it('TOO_DARK và BLUR', () => {
    expect(evaluateQuality({ ...good, brightness: 20 }).state).toBe('TOO_DARK');
    expect(evaluateQuality({ ...good, sharpness: 5 }).state).toBe('BLUR');
  });
  it('TOO_FAR và TOO_CLOSE theo tỷ lệ diện tích', () => {
    expect(evaluateQuality({ ...good, quad: rect(0.3, 0.3, 0.6, 0.6) }).state).toBe('TOO_FAR');
    expect(evaluateQuality({ ...good, quad: rect(0.01, 0.01, 0.99, 0.99) }).state).toBe('TOO_CLOSE');
  });
  it('OFF_CENTER kèm hướng', () => {
    const r = evaluateQuality({ ...good, quad: rect(0.3, 0.1, 0.95, 0.9) });
    expect(r).toEqual({ state: 'OFF_CENTER', direction: 'right' });
  });
  it('CUT_OFF khi trang tràn ra mép khung, hướng về phía bị cắt', () => {
    expect(evaluateQuality({ ...good, quad: rect(0.3, 0.1, 1.0, 0.9) })).toEqual({ state: 'CUT_OFF', direction: 'right' });
    expect(evaluateQuality({ ...good, quad: rect(0.1, 0.0, 0.8, 0.7) })).toEqual({ state: 'CUT_OFF', direction: 'up' });
  });
  it('BLOCKED khi camera bị che (docdetect báo khung phẳng)', () => {
    expect(evaluateQuality({ ...good, quad: null, blocked: true }).state).toBe('BLOCKED');
  });
  it('lời nhắc hướng dẫn cụ thể cho từng tình huống', () => {
    expect(messageFor({ state: 'BLUR' })).toContain('chạm vào màn hình');
    expect(messageFor({ state: 'TOO_DARK' })).toContain('Bật đèn');
    expect(messageFor({ state: 'CUT_OFF', direction: 'down' })).toBe('Trang bị cắt mất một phần. Hãy dịch điện thoại xuống dưới');
    expect(messageFor({ state: 'BLOCKED' })).toContain('bị che');
  });
  it('TILT khi cạnh trên nghiêng quá ngưỡng', () => {
    const tilted: Quad = [{ x: 0.1, y: 0.25 }, { x: 0.9, y: 0.05 }, { x: 0.9, y: 0.75 }, { x: 0.1, y: 0.95 }];
    expect(evaluateQuality({ ...good, quad: tilted }, 1).state).toBe('TILT');
  });
});

describe('autoCapture', () => {
  it('chỉ chụp sau N khung READY liên tiếp', () => {
    const ac = createAutoCapture({ requiredFrames: 3 });
    expect(ac.feed('READY')).toBe(false);
    expect(ac.feed('READY')).toBe(false);
    expect(ac.feed('BLUR')).toBe(false);
    expect(ac.feed('READY')).toBe(false);
    expect(ac.feed('READY')).toBe(false);
    expect(ac.feed('READY')).toBe(true);
  });
  it('không chụp trùng trong lúc chụp và khi cooldown', () => {
    let t = 0;
    const ac = createAutoCapture({ requiredFrames: 1, cooldownMs: 1000 }, () => t);
    expect(ac.feed('READY')).toBe(true);
    expect(ac.feed('READY')).toBe(false);
    ac.finish();
    t = 500;
    expect(ac.feed('READY')).toBe(false);
    t = 1500;
    expect(ac.feed('READY')).toBe(true);
  });
  it('lock chặn tự chụp khi bấm thủ công', () => {
    const ac = createAutoCapture({ requiredFrames: 1 });
    ac.lock();
    expect(ac.feed('READY')).toBe(false);
  });
});

describe('voiceGuide', () => {
  function setup() {
    let t = 0;
    const spoken: string[] = [];
    const guide = createVoiceGuide({ speak: (s) => spoken.push(s), isSpeaking: async () => false }, () => t);
    return { guide, spoken, advance: (ms: number) => { t += ms; } };
  }
  it('không lặp cùng lời nhắc trong khoảng chống lặp', async () => {
    const { guide, spoken, advance } = setup();
    await guide.update({ state: 'TOO_DARK' });
    advance(2000);
    await guide.update({ state: 'TOO_DARK' });
    expect(spoken).toHaveLength(1);
    advance(7000);
    await guide.update({ state: 'TOO_DARK' });
    expect(spoken).toHaveLength(2);
  });
  it('đổi trạng thái thì đọc câu mới sau khoảng tối thiểu', async () => {
    const { guide, spoken, advance } = setup();
    await guide.update({ state: 'TOO_DARK' });
    advance(500);
    await guide.update({ state: 'BLUR' });
    expect(spoken).toHaveLength(1);
    advance(1500);
    await guide.update({ state: 'BLUR' });
    expect(spoken).toHaveLength(2);
  });
  it('không đọc khi đang nói', async () => {
    const speak = vi.fn();
    const guide = createVoiceGuide({ speak, isSpeaking: async () => true }, () => 10_000);
    await guide.update({ state: 'TILT' });
    expect(speak).not.toHaveBeenCalled();
  });
  it('lời nhắc hướng dịch chuyển', () => {
    expect(messageFor({ state: 'OFF_CENTER', direction: 'left' })).toContain('trái');
    expect(messageFor({ state: 'TOO_FAR' })).toContain('lại gần');
    expect(messageFor({ state: 'TOO_CLOSE' })).toContain('ra xa');
  });
});

describe('downsampleRgba', () => {
  const gray = (bytes: number[], rowStride: number) => ({ data: new Uint8Array(bytes), rowStride, pixelStride: 1 });
  const lumaOf = (rgba: Uint8Array) => Array.from(rgba).filter((_, i) => i % 4 === 0);

  it('xoay theo orientation và giữ đúng kích thước (thiếu U/V thì ra ảnh xám)', () => {
    // Khung 4x2, bytesPerRow 4: hàng 0 = 1,2,3,4; hàng 1 = 5,6,7,8
    const y = gray([1, 2, 3, 4, 5, 6, 7, 8], 4);
    const up = downsampleRgba(y, null, null, 4, 2, 'up', 4);
    expect([up.width, up.height]).toEqual([4, 2]);
    expect(lumaOf(up.data)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(Array.from(up.data.slice(0, 4))).toEqual([1, 1, 1, 255]);
    const right = downsampleRgba(y, null, null, 4, 2, 'right', 4);
    expect([right.width, right.height]).toEqual([2, 4]);
    // Xoay 90° CW: hàng đầu ảnh mới là cột đầu ảnh cũ đọc từ dưới lên = 5,1
    expect(lumaOf(right.data).slice(0, 2)).toEqual([5, 1]);
  });

  it('đổi YUV sang RGB với U/V xen kẽ (pixelStride 2)', () => {
    // 2x2 pixel, Y = 100; một mẫu màu dùng chung: U (Cb) = 128, V (Cr) = 200 -> ngả đỏ.
    const y = gray([100, 100, 100, 100], 2);
    const u = { data: new Uint8Array([128]), rowStride: 2, pixelStride: 2 };
    const v = { data: new Uint8Array([200]), rowStride: 2, pixelStride: 2 };
    const out = downsampleRgba(y, u, v, 2, 2, 'up', 2);
    const [r, g, b] = Array.from(out.data.slice(0, 3));
    expect(r).toBeGreaterThan(190);
    expect(g).toBeLessThan(60);
    expect(b).toBe(100);
  });

  it('đo độ sáng trong vùng trang, không tính nền', () => {
    const w = 10;
    const h = 10;
    const rgba = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i += 1) {
      const x = i % w;
      const yy = Math.floor(i / w);
      const inside = x >= 2 && x < 8 && yy >= 2 && yy < 8;
      rgba.fill(inside ? 200 : 20, i * 4, i * 4 + 3);
    }
    const quad = [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }];
    expect(pageBrightness(rgba, w, h, quad)).toBeCloseTo(200, 0);
    expect(pageBrightness(rgba, w, h, null)).toBeLessThan(100);
  });
});
