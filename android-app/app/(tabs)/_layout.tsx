import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../contexts/AuthContext';

export default function TabsLayout() {
  const { session, loading } = useAuth();
  // Android edge-to-edge: thanh điều hướng của hệ thống (nút/vuốt) đè lên đáy màn hình. Chiều cao cố định của
  // tab bar phải cộng thêm vùng đệm này, nếu không tab bị che dù vẫn bấm được.
  const insets = useSafeAreaInsets();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f3f6fa' }}>
        <ActivityIndicator size="large" color="#175ba6" />
      </View>
    );
  }
  if (!session) {
    return <Redirect href="/" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#175ba6',
        tabBarInactiveTintColor: '#405565',
        tabBarLabelStyle: { fontSize: 16, fontWeight: '700', marginBottom: 6 },
        tabBarIconStyle: { display: 'none' },
        tabBarStyle: { height: 68 + insets.bottom, paddingTop: 6, paddingBottom: insets.bottom },
        tabBarItemStyle: { justifyContent: 'center' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Trang chủ', tabBarAccessibilityLabel: 'Trang chủ, chọn nguồn đọc' }}
      />
      <Tabs.Screen
        name="library"
        options={{ title: 'Thư viện', tabBarAccessibilityLabel: 'Thư viện tài liệu đã tải lên' }}
      />
      <Tabs.Screen
        name="audio"
        options={{ title: 'Audio', tabBarAccessibilityLabel: 'Audio sách, nghe sách nói và tìm sách bằng giọng nói' }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'Hồ sơ', tabBarAccessibilityLabel: 'Hồ sơ cá nhân' }}
      />
    </Tabs>
  );
}
