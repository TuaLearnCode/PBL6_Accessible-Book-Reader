/**
 * Test toàn luồng màn quét với engine thật: docdetect_v3 (WebAssembly, bản Node) -> createScanSession (Tracker ->
 * đánh giá chất lượng -> làm mượt -> gợi ý -> tự chụp) -> lời nhắc. Dùng đúng code của app/scan.tsx, nên đổi ngưỡng
 * hay logic mà hỏng hướng dẫn/tự chụp thì test báo ngay.
 *
 * Engine nằm ở modules/docscan/wasm/build/ (gitignore, sinh bởi build-wasm.ps1): chưa build thì bỏ qua cả file.
 */
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { pageBrightness } from '../frame';
import { createScanSession, type Detection, type ScanSession } from '../session';
import { THRESHOLDS } from '../thresholds';
import type { QualityResult } from '../types';
import { messageFor } from '../voiceGuide';
import { FRAME_H, FRAME_W, renderCovered, renderPage, renderSpread, type SyntheticOptions } from './helpers/syntheticPage';

const ENGINE = join(__dirname, '../../../modules/docscan/wasm/build/docdetect.node.js');
const RESULT_SIZE = 17;
const FRAME_MS = 40; // THRESHOLDS.analysisIntervalMs

type Engine = { detect(rgba: Uint8Array): Detection & { found: boolean; reason: number; confidence: number } };

async function loadEngine(): Promise<Engine> {
  const createDocDetect = createRequire(__filename)(ENGINE);
  const m = await createDocDetect();
  expect(m._scan_result_size()).toBe(RESULT_SIZE);
  const out = m._malloc(RESULT_SIZE * 4);
  const buf = m._malloc(FRAME_W * FRAME_H * 4);
  return {
    detect(rgba) {
      m.HEAPU8.set(rgba, buf);
      expect(m._scan_detect(buf, FRAME_W, FRAME_H, out)).toBe(0);
      const o = m.HEAPF32.subarray(out >> 2, (out >> 2) + RESULT_SIZE);
      const found = o[0] === 1;
      return {
        found,
        reason: o[1],
        confidence: o[2],
        corners: found ? Array.from(o.slice(3, 11) as Float32Array) : null,
        blocked: o[1] === 2,
        sharpness: o[12],
        width: FRAME_W,
        height: FRAME_H,
        // Như đường JNI của app: đo độ sáng trong khung Tracker.
        brightness: (quad) => pageBrightness(rgba, FRAME_W, FRAME_H, quad),
      };
    },
  };
}

type Run = { result: QualityResult; capturedAt: number | null; progress: number[]; confidence: number };

/** Đưa cùng một khung vào session trong `ms` (mỗi 40 ms một lần detect), dừng khi tự chụp. */
function run(engine: Engine, rgba: Uint8Array, ms = 2400, session?: ScanSession): Run {
  let now = 1000;
  const start = now;
  // Đồng hồ thời gian chờ sau chụp chỉ dùng khi tạo session mới ở đây.
  session ??= createScanSession({ clock: () => now });
  const detection = engine.detect(rgba); // khung tĩnh: detect một lần là đủ (engine tất định)
  const progress: number[] = [];
  let result: QualityResult = { state: 'NO_PAGE' };
  for (; now - start <= ms; now += FRAME_MS) {
    const step = session.step(detection, now);
    result = step.result;
    progress.push(step.progress);
    if (step.shouldCapture) return { result, capturedAt: now - start, progress, confidence: detection.confidence };
  }
  return { result, capturedAt: null, progress, confidence: detection.confidence };
}

const GOOD = [0.15, 0.15, 0.85, 0.15, 0.85, 0.85, 0.15, 0.85];
/** Trang nhỏ hơn để còn chỗ xoay mà không chạm mép khung. */
const SMALL = [0.2, 0.25, 0.8, 0.25, 0.8, 0.75, 0.2, 0.75];

/** Xoay tứ giác `deg` độ quanh tâm trên khung thật (theo pixel); dương = theo chiều kim đồng hồ trên màn hình. */
function rotate(q: number[], deg: number): number[] {
  const r = (deg * Math.PI) / 180;
  const out: number[] = [];
  for (let i = 0; i < 8; i += 2) {
    const x = (q[i] - 0.5) * FRAME_W;
    const y = (q[i + 1] - 0.5) * FRAME_H;
    out.push(0.5 + (x * Math.cos(r) - y * Math.sin(r)) / FRAME_W, 0.5 + (x * Math.sin(r) + y * Math.cos(r)) / FRAME_H);
  }
  return out;
}

const BAD: [name: string, quad: number[] | null, opts: SyntheticOptions, expected: QualityResult][] = [
  ['ở xa', [0.35, 0.38, 0.65, 0.38, 0.65, 0.62, 0.35, 0.62], {}, { state: 'TOO_FAR' }],
  ['lệch phải', [0.38, 0.2, 0.96, 0.2, 0.96, 0.8, 0.38, 0.8], {}, { state: 'OFF_CENTER', direction: 'right' }],
  ['bị cắt trái', [-0.1, 0.15, 0.6, 0.15, 0.6, 0.85, -0.1, 0.85], {}, { state: 'CUT_OFF', direction: 'left' }],
  ['tràn cả mép trên và dưới', [0.2, -0.02, 0.75, -0.02, 0.75, 1.02, 0.2, 1.02], {}, { state: 'TOO_CLOSE' }],
  // Tràn cả trái lẫn phải: engine không tìm được trang (chỉ còn một dải sáng) -> NO_PAGE; kéo dài thì gợi ý "ra xa".
  ['tràn cả mép trái và phải', [-0.02, 0.2, 1.02, 0.2, 1.02, 0.7, -0.02, 0.7], {}, { state: 'NO_PAGE' }],
  ['thiếu sáng', GOOD, { light: 0.25 }, { state: 'TOO_DARK' }],
  ['mờ', GOOD, { blur: true }, { state: 'BLUR' }],
  ['xiên, đầu trên xa', [0.25, 0.2, 0.75, 0.2, 0.88, 0.85, 0.12, 0.85], {}, { state: 'PERSPECTIVE', direction: 'up' }],
  ['xiên, đầu dưới xa', [0.12, 0.15, 0.88, 0.15, 0.75, 0.8, 0.25, 0.8], {}, { state: 'PERSPECTIVE', direction: 'down' }],
  ['xiên, cạnh trái xa', [0.15, 0.24, 0.85, 0.15, 0.85, 0.85, 0.15, 0.76], {}, { state: 'PERSPECTIVE', direction: 'left' }],
  ['xiên, cạnh phải xa', [0.15, 0.15, 0.85, 0.24, 0.85, 0.76, 0.15, 0.85], {}, { state: 'PERSPECTIVE', direction: 'right' }],
  ['xoay theo chiều kim đồng hồ', rotate(SMALL, 16), {}, { state: 'TILT', rotation: 'cw' }],
  ['xoay ngược chiều kim đồng hồ', rotate(SMALL, -16), {}, { state: 'TILT', rotation: 'ccw' }],
];

describe.skipIf(!existsSync(ENGINE))('màn quét e2e (docdetect_v3 wasm thật)', () => {
  let engine: Engine;
  beforeAll(async () => {
    engine = await loadEngine();
  });

  it('trang tốt: READY, tiến độ tăng đều tới 1 rồi tự chụp đúng một lần', () => {
    const r = run(engine, renderPage(GOOD));
    expect(r.result.state).toBe('READY');
    expect(messageFor(r.result)).toBe('Giữ yên điện thoại, sắp chụp');
    expect(r.capturedAt).not.toBeNull();
    expect(r.capturedAt!).toBeGreaterThanOrEqual(500);
    expect(r.capturedAt!).toBeLessThanOrEqual(1000);
    for (let i = 1; i < r.progress.length; i++) expect(r.progress[i]).toBeGreaterThanOrEqual(r.progress[i - 1]);
    expect(r.progress.filter((p) => p > 0 && p < 1).length).toBeGreaterThanOrEqual(5);
    expect(r.progress[r.progress.length - 1]).toBe(1);
    // Ảnh chụp tốt phải qua được bước kiểm tra sau chụp (THRESHOLDS.minCaptureConfidence).
    expect(r.confidence).toBeGreaterThanOrEqual(THRESHOLDS.minCaptureConfidence);
  });

  it.each(BAD)('%s: hướng dẫn đúng và không tự chụp', (_name, quad, opts, expected) => {
    const r = run(engine, renderPage(quad, opts));
    expect(r.result).toEqual(expected);
    expect(r.capturedAt).toBeNull();
    expect(messageFor(r.result).length).toBeGreaterThan(10);
  });

  it('sách mở hai trang: hướng dẫn chụp trang trái rồi trang phải, không chụp cả hai trang một lúc', () => {
    const session = createScanSession();
    const spread = renderSpread([0.04, 0.33, 0.96, 0.67]);
    const first = run(engine, spread, 1500, session);
    expect(first.result).toEqual({ state: 'SPREAD', side: 'left' });
    expect(first.capturedAt).toBeNull();
    expect(messageFor(first.result)).toContain('sách mở hai trang');
    // Lại gần trang trái: chỉ còn một trang dọc trong khung -> tự chụp, kèm "trang bên trái".
    const left = run(engine, renderPage(GOOD), 2400, session);
    expect(left.result).toEqual({ state: 'READY', side: 'left' });
    expect(left.capturedAt).not.toBeNull();
    expect(session.pageCaptured(false)).toBe('left');
    session.reset();
    session.finish(); // như màn quét sau khi chụp
    const back = run(engine, spread, 1500, session);
    expect(back.result).toEqual({ state: 'SPREAD', side: 'right' });
    expect(messageFor(back.result)).toBe('Hãy đưa camera sang trang bên phải');
    expect(back.capturedAt).toBeNull();
  });

  it.each([
    ['lại gần trang trái, trang phải lộ ra mép phải', [0.1, 0.15, 1.7, 0.85], 'left'],
    ['lại gần trang phải, trang trái lộ ra mép trái', [-0.5, 0.15, 0.9, 0.85], 'right'],
  ] as const)('%s: bắt đúng một trang (dừng ở gáy sách), không kẹt ở SPREAD', (_name, box, side) => {
    const session = createScanSession();
    run(engine, renderSpread([0.04, 0.33, 0.96, 0.67]), 600, session); // vào chế độ hai trang (trang trái)
    if (side === 'right') {
      expect(session.pageCaptured(false)).toBe('left');
      session.reset();
    }
    const r = run(engine, renderSpread([...box]), 2400, session);
    expect(r.result.state).not.toBe('SPREAD');
    expect(r.result.side).toBe(side);
  });

  it('camera bị che lâu: BLOCKED, gợi ý ra xa sau 6 s rồi nhắc nút Chụp ngay sau 20 s', () => {
    const covered = renderCovered();
    expect(run(engine, covered, 1000).result).toEqual({ state: 'BLOCKED' });
    const farther = run(engine, covered, THRESHOLDS.noPageFartherMs + 500);
    expect(farther.result).toEqual({ state: 'BLOCKED', hint: 'farther' });
    expect(messageFor(farther.result)).toContain('nâng điện thoại ra xa');
    const manual = run(engine, covered, THRESHOLDS.noPageManualMs + 500);
    expect(manual.result).toEqual({ state: 'BLOCKED', hint: 'manual' });
    expect(messageFor(manual.result)).toContain('Chụp ngay');
    expect(manual.capturedAt).toBeNull();
  });
});
