import { useFocusEffect, router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../contexts/AuthContext';
import {
  getReadingHistory,
  isBackendConfigured,
  listDocuments,
  type DocumentSummary,
  type ReadingHistoryItem,
} from '../../lib/api';
import { deleteLocalDocument, listLocalDocuments, type LocalDocument } from '../../lib/camera/localLibrary';
import { describePendingRegions } from '../../lib/camera/pipeline';
import { forgetContentCheck } from '../../lib/moderation/checkedStore';
import { pendingVision } from '../../lib/camera/visionStore';
import { formatReadingTime } from '../../lib/reader/format';
import { announceNow } from '../../lib/voice/announcer';

const STATUS_LABEL: Record<DocumentSummary['status'], string> = {
  uploaded: 'Đang chờ xử lý',
  processing: 'Đang xử lý',
  completed: 'Sẵn sàng đọc',
  partial: 'Đọc được một phần',
  failed: 'Xử lý lỗi',
};

type LibraryItem = {
  id: string;
  title: string;
  meta: string;
  createdAt: string;
  readInfo: string | null;
  /** Tài liệu camera-mode lưu trên máy (xoá được ngay tại đây). */
  local: boolean;
};

function readInfoText(seconds: number, pageNumber: number | null): string {
  return `Đã đọc ${formatReadingTime(seconds)}${pageNumber ? `, dừng ở trang ${pageNumber}` : ''}`;
}

function fromLocal(doc: LocalDocument): LibraryItem {
  return {
    id: doc.id,
    title: doc.title,
    meta: 'Ảnh chụp · Lưu trên máy',
    createdAt: doc.createdAt,
    readInfo: doc.reading && doc.reading.readingSeconds > 0
      ? readInfoText(doc.reading.readingSeconds, doc.reading.pageNumber)
      : null,
    local: true,
  };
}

function fromRemote(doc: DocumentSummary, history: ReadingHistoryItem | undefined): LibraryItem {
  return {
    id: doc.id,
    title: doc.title,
    meta: `${doc.sourceType === 'pdf' ? 'PDF' : 'Ảnh chụp'} · ${STATUS_LABEL[doc.status]}`,
    createdAt: doc.createdAt,
    readInfo: history ? readInfoText(history.readingSeconds, history.pageNumber) : null,
    local: false,
  };
}

export default function LibraryScreen() {
  const { session } = useAuth();
  const accessToken = session?.access_token;
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    let cancelled = false;
    setError(null);
    (async () => {
      // Tài liệu trên máy luôn hiển thị được, kể cả khi mất mạng.
      const local = await listLocalDocuments().catch(() => [] as LocalDocument[]);
      // Hình/bảng chưa có mô tả ChatGPT (lúc chụp mất mạng...): mô tả lại ngầm, lưu vào tài liệu trên máy.
      for (const doc of local) {
        if (pendingVision(doc.vision).length > 0) void describePendingRegions(doc.id, accessToken).catch(() => 0);
      }
      let remote: LibraryItem[] = [];
      if (accessToken && isBackendConfigured) {
        try {
          const [documents, history] = await Promise.all([
            listDocuments(accessToken),
            // Lịch sử đọc chỉ là thông tin phụ: lỗi thì vẫn hiển thị danh sách tài liệu.
            getReadingHistory(accessToken).catch(() => [] as ReadingHistoryItem[]),
          ]);
          const byDoc = Object.fromEntries(history.map((h) => [h.documentId, h]));
          remote = documents.map((d) => fromRemote(d, byDoc[d.id]));
        } catch (e) {
          if (!cancelled) setError(e instanceof Error ? e.message : 'Không tải được tài liệu trên máy chủ');
        }
      }
      if (cancelled) return;
      const all = [...local.map(fromLocal), ...remote].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setItems(all);
    })();
    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  useFocusEffect(load);

  function confirmDelete(item: LibraryItem) {
    if (!item.local) return;
    Alert.alert('Xoá tài liệu', `Xoá "${item.title}" khỏi điện thoại?`, [
      { text: 'Huỷ', style: 'cancel' },
      {
        text: 'Xoá',
        style: 'destructive',
        onPress: () => {
          deleteLocalDocument(item.id)
            .then(() => {
              void forgetContentCheck(item.id).catch(() => undefined);
              announceNow('Đã xoá tài liệu.');
              setItems((prev) => prev?.filter((i) => i.id !== item.id) ?? prev);
            })
            .catch(() => setError('Không xoá được tài liệu.'));
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.screen}>
      <Text accessibilityRole="header" style={styles.heading}>Thư viện tài liệu</Text>
      {error && <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>}
      {items === null ? (
        <ActivityIndicator size="large" color="#175ba6" style={styles.loading} />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={items}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={<Text style={styles.empty}>Chưa có tài liệu nào. Hãy chọn PDF hoặc chụp ảnh ở Trang chủ.</Text>}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.title}, ${item.meta}${item.readInfo ? `, ${item.readInfo}` : ''}`}
              accessibilityHint={item.local ? 'Mở để nghe đọc. Nhấn giữ để xoá khỏi máy' : 'Mở để nghe đọc'}
              accessibilityActions={item.local ? [{ name: 'activate' }, { name: 'longpress', label: 'Xoá khỏi máy' }] : undefined}
              onAccessibilityAction={(event) => {
                if (event.nativeEvent.actionName === 'longpress') confirmDelete(item);
                else router.push({ pathname: '/read/[documentId]', params: { documentId: item.id, fromLibrary: '1' } });
              }}
              onPress={() => router.push({ pathname: '/read/[documentId]', params: { documentId: item.id, fromLibrary: '1' } })}
              onLongPress={() => confirmDelete(item)}
              style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
            >
              <View>
                <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
                <Text style={styles.meta}>{item.meta}</Text>
                {item.readInfo && <Text style={styles.history}>{item.readInfo}</Text>}
              </View>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f6fa' },
  heading: { color: '#17365d', fontSize: 27, fontWeight: '700', lineHeight: 36, padding: 24, paddingBottom: 8 },
  list: { gap: 12, padding: 20, paddingTop: 8 },
  loading: { marginTop: 40 },
  empty: { color: '#405565', fontSize: 18, lineHeight: 26, padding: 8 },
  error: { color: '#8b1a1a', backgroundColor: '#fdecec', borderRadius: 8, fontSize: 16, lineHeight: 22, margin: 20, padding: 12 },
  item: { backgroundColor: '#ffffff', borderRadius: 14, elevation: 2, minHeight: 76, justifyContent: 'center', padding: 18 },
  itemPressed: { backgroundColor: '#e8f1fb' },
  title: { color: '#17232e', fontSize: 20, fontWeight: '700', lineHeight: 27 },
  meta: { color: '#405565', fontSize: 16, marginTop: 4 },
  history: { color: '#175ba6', fontSize: 16, fontWeight: '600', marginTop: 4 },
});
