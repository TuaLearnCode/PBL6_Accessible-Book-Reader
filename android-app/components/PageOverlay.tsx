import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import type { Quad } from '../lib/scan/types';

type Props = {
  quad: Quad | null;
  /** Tỷ lệ rộng/cao của khung hình phân tích (đã xoay thẳng đứng). */
  aspect: number;
  ready: boolean;
};

const LINE_WIDTH = 3;
const DOT_SIZE = 14;

/**
 * Vẽ viền 4 góc của trang lên preview bằng View thuần (không cần module native như SVG,
 * nên chạy được trên mọi bản dev build). Preview dùng resizeMode "contain" nên toạ độ
 * chuẩn hoá được quy đổi vào vùng ảnh thực sự hiển thị (có thể có viền hai bên).
 * Chỉ để nhìn; không nhận cảm ứng và ẩn khỏi trình đọc màn hình.
 */
export default function PageOverlay({ quad, aspect, ready }: Props) {
  const [size, setSize] = useState({ width: 0, height: 0 });

  function onLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setSize({ width, height });
  }

  let content = null;
  if (quad && size.width > 0 && size.height > 0) {
    const viewAspect = size.width / size.height;
    const shownWidth = viewAspect > aspect ? size.height * aspect : size.width;
    const shownHeight = viewAspect > aspect ? size.height : size.width / aspect;
    const left = (size.width - shownWidth) / 2;
    const top = (size.height - shownHeight) / 2;
    const points = quad.map((p) => ({ x: left + p.x * shownWidth, y: top + p.y * shownHeight }));
    const color = ready ? '#5cd68a' : '#ffd166';

    content = (
      <>
        {points.map((a, i) => {
          const b = points[(i + 1) % points.length];
          const length = Math.hypot(b.x - a.x, b.y - a.y);
          const angle = Math.atan2(b.y - a.y, b.x - a.x);
          return (
            <View
              key={`edge-${i}`}
              style={{
                position: 'absolute',
                left: (a.x + b.x) / 2 - length / 2,
                top: (a.y + b.y) / 2 - LINE_WIDTH / 2,
                width: length,
                height: LINE_WIDTH,
                backgroundColor: color,
                transform: [{ rotate: `${angle}rad` }],
              }}
            />
          );
        })}
        {points.map((p, i) => (
          <View
            key={`dot-${i}`}
            style={{
              position: 'absolute',
              left: p.x - DOT_SIZE / 2,
              top: p.y - DOT_SIZE / 2,
              width: DOT_SIZE,
              height: DOT_SIZE,
              borderRadius: DOT_SIZE / 2,
              backgroundColor: color,
            }}
          />
        ))}
      </>
    );
  }

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={onLayout}
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    >
      {content}
    </View>
  );
}
