import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useCameraPermission } from 'react-native-vision-camera';

/**
 * Quản lý quyền camera và trạng thái bật/tắt: camera chỉ chạy khi màn hình đang được
 * hiển thị và ứng dụng ở tiền cảnh, nên tự tắt khi chuyển màn hình hoặc xuống nền.
 */
export function useCameraSession() {
  const permission = useCameraPermission();
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => subscription.remove();
  }, []);

  return {
    hasPermission: permission.hasPermission,
    canRequestPermission: permission.canRequestPermission,
    requestPermission: permission.requestPermission,
    isActive: focused && foreground && permission.hasPermission,
  };
}
