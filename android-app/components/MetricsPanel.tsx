import { StyleSheet, Text, View } from 'react-native';
import type { Geometry } from '../lib/scan/types';

export type DisplayMetrics = {
  geometry: Geometry | null;
  brightness: number;
  sharpness: number;
  fps: number;
};

function pct(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

/**
 * Bảng thông số kỹ thuật theo thời gian thực. Chỉ phục vụ người sáng mắt hỗ trợ/kiểm thử;
 * ẩn khỏi trình đọc màn hình vì người dùng khiếm thị đã nhận thông tin qua giọng nói.
 */
export default function MetricsPanel({ geometry, brightness, sharpness, fps }: DisplayMetrics) {
  const rows: [string, string][] = [
    ['Coverage', geometry ? pct(geometry.coverage) : '—'],
    ['Brightness', `${Math.round(brightness)}/255`],
    ['Blur score', sharpness.toFixed(1)],
    ['Tilt', geometry ? `${geometry.tiltDeg.toFixed(1)}°` : '—'],
    ['Skew', geometry ? pct(geometry.skew) : '—'],
    ['Center offset', geometry ? `${pct(geometry.offsetX)}, ${pct(geometry.offsetY)}` : '—'],
    ['Processing FPS', fps.toFixed(1)],
  ];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.panel}
    >
      {rows.map(([label, value]) => (
        <View key={label} style={styles.row}>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.value}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { alignSelf: 'flex-start', backgroundColor: 'rgba(11,22,32,0.7)', borderRadius: 8, marginTop: 8, padding: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', minWidth: 190 },
  label: { color: '#b8c7d6', fontSize: 12 },
  value: { color: '#ffffff', fontSize: 12, fontWeight: '700', marginLeft: 12 },
});
