import type { Point } from './types';

/** 4 góc của hình chữ nhật xoay (tâm, kích thước, góc theo độ) như `cv::RotatedRect`. */
export function boxCorners(cx: number, cy: number, width: number, height: number, angleDeg: number): Point[] {
  const a = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const hw = width / 2;
  const hh = height / 2;
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([dx, dy]) => ({ x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos }));
}
