import type { CameraOrientation } from 'react-native-vision-camera';

/**
 * Lấy mẫu mặt phẳng Y (độ sáng) của khung YUV thành ảnh xám nhỏ, đồng thời xoay thẳng
 * đứng theo `orientation`. Chạy được trong worklet nên chỉ dùng JS thuần.
 */
export function downsampleGray(
  plane: Uint8Array,
  srcWidth: number,
  srcHeight: number,
  bytesPerRow: number,
  orientation: CameraOrientation,
  targetWidth: number,
): { data: Uint8Array; width: number; height: number } {
  'worklet';
  const rotated = orientation === 'left' || orientation === 'right';
  const uprightWidth = rotated ? srcHeight : srcWidth;
  const uprightHeight = rotated ? srcWidth : srcHeight;
  const step = Math.max(1, Math.floor(uprightWidth / targetWidth));
  const width = Math.floor(uprightWidth / step);
  const height = Math.floor(uprightHeight / step);
  const data = new Uint8Array(width * height);

  for (let y = 0; y < height; y += 1) {
    const uy = y * step;
    for (let x = 0; x < width; x += 1) {
      const ux = x * step;
      let sx: number;
      let sy: number;
      if (orientation === 'right') {
        // Xoay 90° theo chiều kim đồng hồ.
        sx = uy;
        sy = srcHeight - 1 - ux;
      } else if (orientation === 'left') {
        sx = srcWidth - 1 - uy;
        sy = ux;
      } else if (orientation === 'down') {
        sx = srcWidth - 1 - ux;
        sy = srcHeight - 1 - uy;
      } else {
        sx = ux;
        sy = uy;
      }
      data[y * width + x] = plane[sy * bytesPerRow + sx];
    }
  }
  return { data, width, height };
}
