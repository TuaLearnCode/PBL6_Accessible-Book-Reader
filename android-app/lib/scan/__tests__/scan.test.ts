import { describe, expect, it, vi } from 'vitest';
import { createAutoCapture } from '../autoCapture';
import { downsampleRgba, pageBrightness } from '../frame';
import { checkCapturedPage } from '../captureCheck';
import { parseNextOrAnalyze, pickNextOrAnalyze } from '../commands';
import { evaluateQuality, quadPixelAspect, signedTiltDegrees } from '../quality';
import { createScanSession, type Detection } from '../session';
import { THRESHOLDS } from '../thresholds';
import { createTracker, steadyProgress, updateTracker } from '../tracker';
import type { FrameMetrics, Quad } from '../types';
import { createVoiceGuide, keyFor, messageFor } from '../voiceGuide';

function rect(x0: number, y0: number, x1: number, y1: number): Quad {
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
}

/** Hình vuông xoay `deg` độ quanh tâm (aspect = 1); dương = theo chiều kim đồng hồ trên màn hình. */
function rotated(deg: number): Quad {
  const r = (deg * Math.PI) / 180;
  return [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]].map(([x, y]) => ({
    x: 0.5 + x * Math.cos(r) - y * Math.sin(r),
    y: 0.5 + x * Math.sin(r) + y * Math.cos(r),
  })) as Quad;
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
  it('TILT khi trang xoay quá ngưỡng, kèm chiều cần xoay điện thoại', () => {
    expect(evaluateQuality({ ...good, quad: rotated(20) }, 1)).toEqual({ state: 'TILT', rotation: 'cw' });
    expect(evaluateQuality({ ...good, quad: rotated(-20) }, 1)).toEqual({ state: 'TILT', rotation: 'ccw' });
  });
  it('trang tràn cả hai mép đối nhau: TOO_CLOSE thay vì CUT_OFF', () => {
    expect(evaluateQuality({ ...good, quad: rect(0.0, 0.2, 1.0, 0.7) }).state).toBe('TOO_CLOSE');
    expect(evaluateQuality({ ...good, quad: rect(0.2, 0.0, 0.7, 1.0) }).state).toBe('TOO_CLOSE');
  });
  it('PERSPECTIVE kèm phía trang ở xa hơn, kể cả hình thang trái/phải (không nhầm thành TILT)', () => {
    const topShort: Quad = [{ x: 0.25, y: 0.1 }, { x: 0.75, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.1, y: 0.9 }];
    const bottomShort: Quad = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.75, y: 0.9 }, { x: 0.25, y: 0.9 }];
    const leftShort: Quad = [{ x: 0.2, y: 0.25 }, { x: 0.8, y: 0.1 }, { x: 0.8, y: 0.9 }, { x: 0.2, y: 0.75 }];
    const rightShort: Quad = [{ x: 0.2, y: 0.1 }, { x: 0.8, y: 0.25 }, { x: 0.8, y: 0.75 }, { x: 0.2, y: 0.9 }];
    expect(evaluateQuality({ ...good, quad: topShort }, 1)).toEqual({ state: 'PERSPECTIVE', direction: 'up' });
    expect(evaluateQuality({ ...good, quad: bottomShort }, 1)).toEqual({ state: 'PERSPECTIVE', direction: 'down' });
    expect(evaluateQuality({ ...good, quad: leftShort }, 1)).toEqual({ state: 'PERSPECTIVE', direction: 'left' });
    expect(evaluateQuality({ ...good, quad: rightShort }, 1)).toEqual({ state: 'PERSPECTIVE', direction: 'right' });
    expect(signedTiltDegrees(leftShort, 1)).toBeCloseTo(0, 5);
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
  it('lời nhắc xoay / chụp xiên / không thấy trang lâu nói rõ cách sửa', () => {
    expect(messageFor({ state: 'TILT', rotation: 'cw' })).toContain('sang phải, theo chiều kim đồng hồ');
    expect(messageFor({ state: 'TILT', rotation: 'ccw' })).toContain('sang trái, ngược chiều kim đồng hồ');
    expect(messageFor({ state: 'PERSPECTIVE', direction: 'up' })).toBe(
      'Đầu trên điện thoại đang cao hơn. Hãy hạ nhẹ đầu trên xuống cho song song với trang',
    );
    expect(messageFor({ state: 'PERSPECTIVE', direction: 'left' })).toContain('hạ nhẹ cạnh trái');
    expect(messageFor({ state: 'NO_PAGE', hint: 'farther' })).toContain('nâng điện thoại ra xa');
    expect(messageFor({ state: 'BLOCKED', hint: 'manual' })).toContain('Chụp ngay');
  });
  it('đổi chiều xoay hoặc thêm gợi ý thì là lời nhắc mới', () => {
    expect(keyFor({ state: 'TILT', rotation: 'cw' })).not.toBe(keyFor({ state: 'TILT', rotation: 'ccw' }));
    expect(keyFor({ state: 'NO_PAGE' })).not.toBe(keyFor({ state: 'NO_PAGE', hint: 'farther' }));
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

describe('steadyProgress', () => {
  it('tăng đều theo thời gian đứng yên tới 1, về 0 khi mất trang', () => {
    const t = createTracker();
    const q = [0.1, 0.1, 0.9, 0.1, 0.9, 0.9, 0.1, 0.9];
    const values: number[] = [];
    for (let now = 0; now <= 800; now += 40) {
      updateTracker(t, q, now);
      values.push(steadyProgress(t, now));
    }
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
    expect(values.some((v) => v > 0.3 && v < 0.7)).toBe(true); // có giá trị giữa chừng, không nhảy thẳng
    expect(values[values.length - 1]).toBe(1);
    updateTracker(t, null, 840);
    expect(steadyProgress(t, 840)).toBe(0);
  });
});

describe('scanSession', () => {
  const none: Detection = { corners: null, blocked: false, sharpness: 0, width: 9, height: 16, brightness: () => 0 };
  const page: Detection = {
    corners: [0.15, 0.15, 0.85, 0.15, 0.85, 0.85, 0.15, 0.85],
    blocked: false,
    sharpness: 500,
    width: 9,
    height: 16,
    brightness: () => 200,
  };

  it('không thấy trang lâu thì gợi ý ra xa, rồi nhắc nút Chụp ngay; thấy trang thì đặt lại', () => {
    const s = createScanSession();
    let now = 1000;
    const run = (d: Detection, ms: number) => {
      let last = s.step(d, now);
      for (const end = now + ms; now < end; now += 40) last = s.step(d, now);
      return last.result;
    };
    expect(run(none, 1000).hint).toBeUndefined();
    expect(run(none, THRESHOLDS.noPageFartherMs).hint).toBe('farther');
    expect(run(none, THRESHOLDS.noPageManualMs).hint).toBe('manual');
    expect(run(page, 1000).state).not.toBe('NO_PAGE');
    expect(run(none, 1000).hint).toBeUndefined();
  });

  it('tự chụp một lần khi đứng yên, tiến độ chạm 1 trước đó', () => {
    let now = 0;
    const s = createScanSession({ clock: () => now });
    const progress: number[] = [];
    let shots = 0;
    for (; now < 3000; now += 40) {
      const r = s.step(page, now);
      progress.push(r.progress);
      if (r.shouldCapture) {
        shots += 1;
        break;
      }
    }
    expect(shots).toBe(1);
    expect(progress[progress.length - 1]).toBe(1);
    expect(progress.filter((p) => p > 0 && p < 1).length).toBeGreaterThanOrEqual(3);
  });
});

describe('checkCapturedPage', () => {
  it('chưa rõ trang khi không cắt được hoặc độ tin cậy thấp (trừ khi dùng khung Tracker)', () => {
    expect(checkCapturedPage({ cropped: false, confidence: 1, usedHint: false })).toBe('unclear');
    expect(checkCapturedPage({ cropped: true, confidence: 0.2, usedHint: false })).toBe('unclear');
    expect(checkCapturedPage({ cropped: true, confidence: 0, usedHint: true })).toBe('ok');
    expect(checkCapturedPage({ cropped: true, confidence: 0.9, usedHint: false })).toBe('ok');
  });
});

describe('sách mở hai trang', () => {
  it('tứ giác nằm ngang là SPREAD, trang đơn dọc thì không', () => {
    const spread = rect(0.05, 0.33, 0.95, 0.67);
    expect(quadPixelAspect(spread, 9 / 16)).toBeGreaterThan(1.4);
    expect(evaluateQuality({ ...good, quad: spread }).state).toBe('SPREAD');
    expect(quadPixelAspect(rect(0.15, 0.15, 0.85, 0.85), 9 / 16)).toBeLessThan(0.7);
  });

  it('session: gặp SPREAD thì chụp trang trái trước, rồi trang phải, rồi thôi', () => {
    let now = 0;
    const s = createScanSession({ clock: () => now });
    const det = (corners: number[]): Detection => ({
      corners, blocked: false, sharpness: 500, width: 9, height: 16, brightness: () => 200,
    });
    const spread = det([0.05, 0.33, 0.95, 0.33, 0.95, 0.67, 0.05, 0.67]);
    const single = det([0.15, 0.15, 0.85, 0.15, 0.85, 0.85, 0.15, 0.85]);
    const run = (d: Detection, ms = 400) => {
      let last = s.step(d, now);
      for (const end = now + ms; now < end; now += 40) last = s.step(d, now);
      return last.result;
    };
    expect(s.spreadTarget()).toBeNull();
    expect(run(spread)).toEqual({ state: 'SPREAD', side: 'left' });
    expect(messageFor({ state: 'SPREAD', side: 'left' })).toContain('trang bên trái');
    expect(run(single)).toEqual({ state: 'READY', side: 'left' });
    expect(messageFor({ state: 'READY', side: 'left' })).toBe('Giữ yên điện thoại, sắp chụp trang bên trái');
    // Chụp tay cả hai trang một lúc: không chuyển trang.
    expect(s.pageCaptured(true)).toBeNull();
    expect(s.pageCaptured(false)).toBe('left');
    s.reset(); // sau mỗi lần chụp: không mất chế độ hai trang
    expect(run(spread)).toEqual({ state: 'SPREAD', side: 'right' });
    expect(messageFor({ state: 'SPREAD', side: 'right' })).toBe('Hãy đưa camera sang trang bên phải');
    expect(run(single)).toEqual({ state: 'READY', side: 'right' });
    expect(s.pageCaptured(false)).toBe('right');
    expect(s.spreadTarget()).toBeNull();
    s.reset();
    expect(run(single)).toEqual({ state: 'READY' });
    expect(s.pageCaptured(false)).toBeNull(); // trang đơn: không ở chế độ hai trang
  });

  it('resetSpread bỏ chế độ hai trang', () => {
    const s = createScanSession();
    const spread: Detection = {
      corners: [0.05, 0.33, 0.95, 0.33, 0.95, 0.67, 0.05, 0.67],
      blocked: false, sharpness: 500, width: 9, height: 16, brightness: () => 200,
    };
    for (let now = 0; now < 400; now += 40) s.step(spread, now);
    expect(s.spreadTarget()).toBe('left');
    s.resetSpread();
    expect(s.spreadTarget()).toBeNull();
  });
});

describe('lật trang tiếp hay phân tích', () => {
  it('hiểu câu trả lời tiếng Việt, có dấu hoặc không', () => {
    expect(parseNextOrAnalyze('Lật trang tiếp')).toBe('next');
    expect(parseNextOrAnalyze('chụp tiếp đi')).toBe('next');
    expect(parseNextOrAnalyze('có')).toBe('next');
    expect(parseNextOrAnalyze('phân tích')).toBe('analyze');
    expect(parseNextOrAnalyze('không, phân tích đi')).toBe('analyze');
    expect(parseNextOrAnalyze('không lật nữa')).toBe('analyze');
    expect(parseNextOrAnalyze('xong rồi')).toBe('analyze');
    expect(parseNextOrAnalyze('bat dau doc')).toBe('analyze');
    expect(parseNextOrAnalyze('ừm')).toBeNull();
    expect(parseNextOrAnalyze('')).toBeNull();
  });
  it('chọn cách nghe rõ ràng đầu tiên', () => {
    expect(pickNextOrAnalyze(['ừm', 'lật tiếp'])).toBe('next');
    expect(pickNextOrAnalyze(['ừm', 'à'])).toBeNull();
  });
});
