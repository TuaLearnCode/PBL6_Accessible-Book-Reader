import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { uploadDocument, type DocumentSource } from '../lib/api';
import { formatSize } from '../lib/pickers';

export default function SourcePreviewScreen() {
  const { session, loading } = useAuth();
  const params = useLocalSearchParams<{
    uri?: string; name?: string; mimeType?: string; size?: string; sourceType?: string;
  }>();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (loading) {
    return <SafeAreaView style={[styles.screen, styles.center]}><ActivityIndicator size="large" color="#175ba6" /></SafeAreaView>;
  }
  if (!session) return <Redirect href="/" />;

  const { uri, name, mimeType } = params;
  const sourceType = params.sourceType === 'pdf' || params.sourceType === 'camera'
    ? (params.sourceType as DocumentSource)
    : null;
  if (!uri || !name || !mimeType || !sourceType) return <Redirect href="/(tabs)" />;

  const accessToken = session.access_token;
  const size = params.size ? Number(params.size) : null;
  const isImage = sourceType === 'camera';

  async function upload() {
    setUploading(true);
    setError(null);
    try {
      await uploadDocument(accessToken, { uri: uri!, name: name!, mimeType: mimeType! }, sourceType!);
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể tải tệp lên. Vui lòng thử lại.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.heading}>Xác nhận nguồn đọc</Text>

        <View style={styles.card}>
          {isImage ? (
            <Image
              accessibilityLabel="Ảnh xem trước tài liệu"
              resizeMode="contain"
              source={{ uri }}
              style={styles.image}
            />
          ) : (
            <View accessible accessibilityLabel="Tệp PDF đã chọn" style={styles.pdfBadge}>
              <Text style={styles.pdfText}>PDF</Text>
            </View>
          )}
          <Text style={styles.fileName}>{name}</Text>
          <Text style={styles.meta}>
            {isImage ? 'Ảnh chụp' : 'Tệp PDF'} · {formatSize(size != null && !Number.isNaN(size) ? size : null)}
          </Text>
        </View>

        {done && (
          <Text accessibilityLiveRegion="assertive" style={styles.success}>
            Đã tải tài liệu lên thành công. Hệ thống sẽ xử lý để bạn nghe đọc ở bước tiếp theo.
          </Text>
        )}
        {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}

        {done ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/(tabs)')}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryPressed]}
          >
            <Text style={styles.primaryText}>Về trang chủ</Text>
          </Pressable>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              disabled={uploading}
              onPress={upload}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryPressed, uploading && styles.disabled]}
            >
              {uploading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryText}>{error ? 'Thử tải lên lại' : 'Tải lên'}</Text>}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={uploading}
              onPress={() => router.back()}
              style={({ pressed }) => [styles.outlineButton, pressed && styles.outlinePressed, uploading && styles.disabled]}
            >
              <Text style={styles.outlineText}>Chọn lại</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f6fa' },
  center: { alignItems: 'center', justifyContent: 'center' },
  content: { padding: 24, paddingBottom: 40 },
  heading: { color: '#17365d', fontSize: 27, fontWeight: '700', lineHeight: 36, marginBottom: 20 },
  card: { backgroundColor: '#ffffff', borderRadius: 14, elevation: 2, padding: 20 },
  image: { backgroundColor: '#e8f1fb', borderRadius: 10, height: 300, width: '100%' },
  pdfBadge: { alignItems: 'center', alignSelf: 'center', backgroundColor: '#e8f1fb', borderRadius: 14, height: 120, justifyContent: 'center', width: 100 },
  pdfText: { color: '#175ba6', fontSize: 30, fontWeight: '700' },
  fileName: { color: '#17232e', fontSize: 18, fontWeight: '600', marginTop: 16 },
  meta: { color: '#405565', fontSize: 16, marginTop: 4 },
  success: { color: '#285f38', fontSize: 17, lineHeight: 24, marginTop: 16 },
  error: { color: '#8b1a1a', backgroundColor: '#fdecec', borderRadius: 8, fontSize: 16, lineHeight: 22, marginTop: 16, padding: 12 },
  primaryButton: { alignItems: 'center', backgroundColor: '#175ba6', borderRadius: 10, justifyContent: 'center', marginTop: 24, minHeight: 54 },
  primaryPressed: { backgroundColor: '#10467f' },
  primaryText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
  outlineButton: { alignItems: 'center', borderColor: '#175ba6', borderRadius: 10, borderWidth: 2, justifyContent: 'center', marginTop: 16, minHeight: 54 },
  outlinePressed: { backgroundColor: '#e8f1fb' },
  outlineText: { color: '#17365d', fontSize: 18, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
