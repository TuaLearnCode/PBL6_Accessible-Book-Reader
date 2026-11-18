import { describe, expect, it, vi } from 'vitest';
import { createAutoCapture } from '../autoCapture';
import { downsampleGray } from '../frame';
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
    const r = evaluateQuality({ ...good, quad: rect(0.3, 0.1, 1.0, 0.9) });
    expect(r).toEqual({ state: 'OFF_CENTER', direction: 'right' });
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

describe('downsampleGray', () => {
  it('xoay theo orientation và giữ đúng kích thước', () => {
    // Khung 4x2, bytesPerRow 4: hàng 0 = 1,2,3,4; hàng 1 = 5,6,7,8
    const plane = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const up = downsampleGray(plane, 4, 2, 4, 'up', 4);
    expect([up.width, up.height]).toEqual([4, 2]);
    expect(Array.from(up.data)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const right = downsampleGray(plane, 4, 2, 4, 'right', 2);
    expect([right.width, right.height]).toEqual([2, 4]);
    // Xoay 90° CW: hàng đầu ảnh mới là cột đầu ảnh cũ đọc từ dưới lên = 5,1
    expect(Array.from(right.data).slice(0, 2)).toEqual([5, 1]);
  });
});
