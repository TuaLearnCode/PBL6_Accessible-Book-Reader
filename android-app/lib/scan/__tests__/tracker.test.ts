import { describe, expect, it } from 'vitest';
import { area, createTracker, currentTracked, stepTracker, updateTracker } from '../tracker';

// Chép nguyên bộ test của doclayout/Scan/App/src/__tests__/tracker.test.ts (đổi tên hàm theo bản TypeScript).
const quad = (dx = 0, dy = 0) => [0.2 + dx, 0.2 + dy, 0.8 + dx, 0.2 + dy, 0.8 + dx, 0.8 + dy, 0.2 + dx, 0.8 + dy];

describe('Tracker', () => {
  it('chỉ hiện khung sau khi thấy liên tiếp đủ số lần', () => {
    const t = createTracker();
    updateTracker(t, quad(), 0);
    expect(stepTracker(t, 16, 16).visible).toBe(false);
    updateTracker(t, quad(0.005), 60);
    expect(stepTracker(t, 76, 16).visible).toBe(true);
  });

  it('bỏ qua một lần detect nhảy xa, đi theo khi nhảy được xác nhận', () => {
    const t = createTracker();
    updateTracker(t, quad(), 0);
    updateTracker(t, quad(), 50);
    updateTracker(t, quad(0.3), 100); // lẻ tẻ
    expect(currentTracked(t, 100)![0]).toBeCloseTo(0.2, 5);
    updateTracker(t, quad(0.3), 150); // xác nhận
    expect(currentTracked(t, 150)![0]).toBeCloseTo(0.5, 5);
  });

  it('bỏ qua ứng viên sai chỉ lệch hai góc, giữ trạng thái đứng yên', () => {
    const t = createTracker();
    for (let now = 0; now <= 800; now += 50) updateTracker(t, quad(), now);
    const wrong = quad();
    wrong[5] += 0.1; // BR xuống dưới
    wrong[7] += 0.1; // BL xuống dưới
    updateTracker(t, wrong, 850);
    expect(currentTracked(t, 850)![5]).toBeCloseTo(0.8, 5);
    updateTracker(t, quad(), 900);
    expect(stepTracker(t, 900, 16).steady).toBe(true);
  });

  it('bám theo khi máy lia đều, không trễ xa', () => {
    const t = createTracker();
    let now = 0;
    for (let i = 0; i < 40; i++, now += 50) updateTracker(t, quad(i * 0.005), now);
    // Thật đang ở 0.2 + 39 * 0.005; bản cũ (hệ số bám theo ngưỡng nhảy) trễ > 0,01 ở tốc độ này.
    expect(0.2 + 39 * 0.005 - currentTracked(t, now - 50)![0]).toBeLessThan(0.006);
  });

  it('làm mượt rung nhỏ', () => {
    const t = createTracker();
    updateTracker(t, quad(), 0);
    updateTracker(t, quad(), 50);
    updateTracker(t, quad(0.01), 100);
    const x = currentTracked(t, 100)![0];
    expect(x).toBeGreaterThan(0.2);
    expect(x).toBeLessThan(0.205);
  });

  it('báo đứng yên sau steadyMs, mất khi rung mạnh', () => {
    const t = createTracker();
    for (let now = 0; now <= 800; now += 50) updateTracker(t, quad(), now);
    expect(stepTracker(t, 800, 16).steady).toBe(true);
    updateTracker(t, quad(0.045), 850); // vượt ngưỡng ra 3%, dưới ngưỡng nhảy 5%
    expect(stepTracker(t, 860, 16).steady).toBe(false);
  });

  it('trôi chậm vẫn bị phát hiện', () => {
    const t = createTracker();
    let now = 0;
    for (; now <= 800; now += 50) updateTracker(t, quad(), now);
    for (let i = 1; i <= 10; i++, now += 50) updateTracker(t, quad(i * 0.006), now);
    expect(stepTracker(t, now, 16).steady).toBe(false);
  });

  it('giữ khung một lúc khi mất dấu rồi bỏ', () => {
    const t = createTracker();
    updateTracker(t, quad(), 0);
    updateTracker(t, quad(), 50);
    updateTracker(t, null, 100);
    expect(stepTracker(t, 300, 16).visible).toBe(true);
    expect(stepTracker(t, 600, 16).visible).toBe(false);
    stepTracker(t, 800, 16);
    expect(currentTracked(t, 800)).toBeNull();
  });

  it('tính diện tích', () => {
    expect(area(quad())).toBeCloseTo(0.36, 5);
  });
});
