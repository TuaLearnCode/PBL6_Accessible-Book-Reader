import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Polygon } from 'react-native-svg';
import type { Quad } from '../lib/scan/types';

type Props = {
  quad: Quad | null;
  /** Tỷ lệ rộng/cao của khung hình phân tích (đã xoay thẳng đứng). */
  aspect: number;
  ready: boolean;
};

/**
 * Vẽ polygon 4 góc của trang lên preview. Preview dùng resizeMode "contain" nên toạ độ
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
      <Svg width={size.width} height={size.height}>
        <Polygon
          points={points.map((p) => `${p.x},${p.y}`).join(' ')}
          fill={ready ? 'rgba(92,214,138,0.18)' : 'rgba(255,209,102,0.12)'}
          stroke={color}
          strokeWidth={3}
        />
        {points.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={7} fill={color} />
        ))}
      </Svg>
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
