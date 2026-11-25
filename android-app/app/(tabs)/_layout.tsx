import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../../contexts/AuthContext';

export default function TabsLayout() {
  const { session, loading } = useAuth();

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
        tabBarStyle: { height: 68, paddingTop: 6 },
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
        name="profile"
        options={{ title: 'Hồ sơ', tabBarAccessibilityLabel: 'Hồ sơ cá nhân' }}
      />
    </Tabs>
  );
}
