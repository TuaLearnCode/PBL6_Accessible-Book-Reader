import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { uploadPdf, type DocumentSource } from '../lib/api';
import { processCameraImages } from '../lib/camera/pipeline';
import { formatSize } from '../lib/pickers';
import { announce, announceNow } from '../lib/voice/announcer';
import { analyzingPageOf, MSG, skippedPages } from '../lib/voice/messages';

/** Một trang đã chụp từ màn quét (chụp liên tục nhiều trang). */
type CapturedPage = { uri: string; previewUri?: string };

/** Đọc tham số `pages` (JSON) của màn quét; sai định dạng thì bỏ qua. */
function parsePages(raw: string | undefined): CapturedPage[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((p): p is CapturedPage => typeof p?.uri === 'string' && p.uri.length > 0);
  } catch {
    return [];
  }
}

export default function SourcePreviewScreen() {
  const { session, loading } = useAuth();
  const accessToken = session?.access_token ?? null;
  const params = useLocalSearchParams<{
    uri?: string; name?: string; mimeType?: string; size?: string; sourceType?: string; prepared?: string;
    autoProcess?: string;
    /** Bản "Rõ chữ" để xem (OCR vẫn đọc `uri`). */
    previewUri?: string;
    /** Nhiều trang chụp liên tục (JSON CapturedPage[]); có thì dùng thay cho `uri`. */
    pages?: string;
  }>();
  const captured = parsePages(params.pages);
  const pageUris = captured.length > 0 ? captured.map((p) => p.uri) : params.uri ? [params.uri] : [];
  const pagesKey = pageUris.join('|');
  /** Ảnh vừa chụp (màn quét hoặc camera hệ thống): tự nhận dạng, người dùng không phải tìm nút. */
  const autoProcess = params.autoProcess === '1' && params.sourceType === 'camera' && pagesKey.length > 0;
  // Tự nhận dạng thì bận ngay từ đầu (không chớp nút "Nhận dạng và đọc" trước khi effect chạy).
  const [uploading, setUploading] = useState(autoProcess);
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const autoStarted = useRef(false);

  /**
   * Camera-mode: nắn trang, bố cục, Tesseract, ghép đoạn và lưu đều chạy trên máy; chỉ ảnh cắt hình/bảng/công thức
   * được gửi đi mô tả. Nơi gọi đặt trạng thái bận trước (`startRecognition`, hoặc state ban đầu khi tự nhận dạng).
   */
  const runRecognition = useCallback(async () => {
    const uris = pagesKey ? pagesKey.split('|') : [];
    try {
      const { document, undescribed, skipped } = await processCameraImages(uris, {
        alreadyPrepared: params.prepared === '1',
        accessToken,
        onStage: (s, page, total) => {
          const text = {
            preparing: MSG.preparing,
            analyzing: analyzingPageOf(page, total),
            describing: MSG.describing,
            saving: MSG.saving,
          }[s];
          setStage(text);
          // Xếp hàng sau câu đang đọc (vd. "Đã chụp ảnh xong") thay vì ngắt ngang. Nhiều trang: chỉ đọc tiến độ
          // từng trang, không đọc lại "đang mô tả hình" cho mỗi trang.
          if (s === 'analyzing' || (total === 1 && s !== 'saving')) announce(text);
        },
      });
      if (skipped > 0) announce(skippedPages(skipped));
      if (undescribed > 0) announce(MSG.undescribed);
      // Màn đọc sẽ hỏi "Ảnh đã xử lý xong, bạn có muốn bắt đầu đọc không?".
      router.replace({ pathname: '/read/[documentId]', params: { documentId: document.id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không nhận dạng được trang. Vui lòng thử lại.');
      announceNow(MSG.recognizeFailed);
    } finally {
      setUploading(false);
      setStage(null);
    }
  }, [accessToken, pagesKey, params.prepared]);

  /** Nút "Nhận dạng và đọc" / "Nhận dạng lại". */
  const startRecognition = useCallback(() => {
    if (!pagesKey) return;
    setUploading(true);
    setError(null);
    void runRecognition();
  }, [pagesKey, runRecognition]);

  useEffect(() => {
    if (loading || !session || autoStarted.current || !autoProcess) return;
    autoStarted.current = true;
    void runRecognition();
  }, [autoProcess, loading, session, runRecognition]);

  if (loading) {
    return <SafeAreaView style={[styles.screen, styles.center]}><ActivityIndicator size="large" color="#175ba6" /></SafeAreaView>;
  }
  if (!session) return <Redirect href="/" />;

  const uri = pageUris[0];
  const { name, mimeType } = params;
  const previewUri = captured.length > 0 ? captured[0].previewUri : params.previewUri;
  const pageCount = pageUris.length;
  const sourceType = params.sourceType === 'pdf' || params.sourceType === 'camera'
    ? (params.sourceType as DocumentSource)
    : null;
  if (!uri || !name || !mimeType || !sourceType) return <Redirect href="/(tabs)" />;

  const size = params.size ? Number(params.size) : null;
  const isImage = sourceType === 'camera';

  async function upload() {
    setUploading(true);
    setError(null);
    announceNow(MSG.uploading);
    try {
      const result = await uploadPdf(accessToken!, { uri: uri!, name: name!, mimeType: mimeType! });
      // Màn đọc tự chờ Backend/AI xử lý xong rồi bắt đầu đọc.
      router.replace({ pathname: '/read/[documentId]', params: { documentId: result.documentId } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể tải tệp lên. Vui lòng thử lại.');
      announceNow(MSG.uploadFailed);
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
              source={{ uri: previewUri || uri }}
              style={styles.image}
            />
          ) : (
            <View accessible accessibilityLabel="Tệp PDF đã chọn" style={styles.pdfBadge}>
              <Text style={styles.pdfText}>PDF</Text>
            </View>
          )}
          <Text style={styles.fileName}>{name}</Text>
          <Text style={styles.meta}>
            {isImage && params.prepared === '1'
              ? `Ảnh chụp · ${pageCount > 1 ? `${pageCount} trang, xem trước trang 1 · ` : ''}đã cắt theo trang`
              : `${isImage ? 'Ảnh chụp' : 'Tệp PDF'} · ${formatSize(size != null && !Number.isNaN(size) ? size : null)}`}
          </Text>
        </View>

        {stage && <Text accessibilityLiveRegion="polite" style={styles.stage}>{stage}</Text>}
        {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: uploading, busy: uploading }}
          disabled={uploading}
          onPress={isImage ? startRecognition : upload}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryPressed, uploading && styles.disabled]}
        >
          {uploading ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.primaryText}>
              {isImage ? (error ? 'Nhận dạng lại' : 'Nhận dạng và đọc') : error ? 'Thử tải lên lại' : 'Tải lên và đọc'}
            </Text>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={uploading}
          onPress={() => router.back()}
          style={({ pressed }) => [styles.outlineButton, pressed && styles.outlinePressed, uploading && styles.disabled]}
        >
          <Text style={styles.outlineText}>Chọn lại</Text>
        </Pressable>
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
  stage: { color: '#17365d', fontSize: 18, fontWeight: '600', marginTop: 16 },
  error: { color: '#8b1a1a', backgroundColor: '#fdecec', borderRadius: 8, fontSize: 16, lineHeight: 22, marginTop: 16, padding: 12 },
  primaryButton: { alignItems: 'center', backgroundColor: '#175ba6', borderRadius: 10, justifyContent: 'center', marginTop: 24, minHeight: 54 },
  primaryPressed: { backgroundColor: '#10467f' },
  primaryText: { color: '#ffffff', fontSize: 18, fontWeight: '700' },
  outlineButton: { alignItems: 'center', borderColor: '#175ba6', borderRadius: 10, borderWidth: 2, justifyContent: 'center', marginTop: 16, minHeight: 54 },
  outlinePressed: { backgroundColor: '#e8f1fb' },
  outlineText: { color: '#17365d', fontSize: 18, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
