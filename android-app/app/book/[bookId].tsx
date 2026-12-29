import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AudioButton from '../../components/AudioButton';
import MicPermissionCard from '../../components/MicPermissionCard';
import { useAuth } from '../../contexts/AuthContext';
import { SEEK_SECONDS, useBookPlayer } from '../../hooks/useBookPlayer';
import { useLatest } from '../../hooks/useLatest';
import { useVoiceCommand } from '../../hooks/useVoiceCommand';
import type { Book, Chapter } from '../../lib/audio/catalog';
import { pickAudioCommand } from '../../lib/audio/commands';
import { fetchBook, fetchProgress } from '../../lib/audio/library';
import { formatTime, resumePoint, type Progress } from '../../lib/audio/progress';
import { announceNow } from '../../lib/voice/announcer';

type Data = { book: Book; chapters: Chapter[]; rows: Progress[] };

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/audio'));

export default function BookScreen() {
  const { session, loading } = useAuth();
  const { bookId, autoplay } = useLocalSearchParams<{ bookId: string; autoplay?: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const userId = session?.user.id;

  /** Tải sách + lịch sử nghe; chỉ đặt state khi có kết quả. */
  const fetchData = useCallback(() => {
    Promise.all([fetchBook(bookId), fetchProgress(bookId)]).then(
      ([result, rows]) => {
        setLoadError(null);
        setData({ ...result, rows });
      },
      (e: Error) => {
        setLoadError(e.message);
        announceNow('Không tải được sách. Hãy kiểm tra mạng rồi bấm Thử lại.');
      },
    );
  }, [bookId]);

  /** Nút Thử lại: bỏ thông báo lỗi cũ (hiện vòng xoay) rồi tải lại. */
  const retryLoad = useCallback(() => {
    setLoadError(null);
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (userId && bookId) fetchData();
  }, [userId, bookId, fetchData]);

  if (!loading && !session) return <Redirect href="/" />;
  if (!bookId) return <Redirect href="/(tabs)/audio" />;
  if (data) return <Player data={data} autoplay={autoplay === '1'} />;

  return (
    <SafeAreaView style={[styles.screen, styles.center]}>
      {loadError ? (
        <>
          <Text accessibilityLiveRegion="polite" style={styles.meta}>Không tải được sách: {loadError}</Text>
          <AudioButton primary label="Thử lại" onPress={retryLoad} />
        </>
      ) : (
        <ActivityIndicator size="large" color="#175ba6" />
      )}
      <AudioButton label="Quay lại" onPress={goBack} />
    </SafeAreaView>
  );
}

function Player({ data, autoplay }: { data: Data; autoplay: boolean }) {
  const { book, chapters } = data;
  const { status, index, rows, speed, error, load, select, play, pause, retry, seekBy, cycleSpeed } = useBookPlayer(
    book.id,
    chapters,
    data.rows,
  );
  const focusedRef = useRef(true);

  const voice = useVoiceCommand({
    // Dừng sách trước khi mở micro để không thu lại giọng đọc.
    beforeListen: pause,
    onTranscripts: (alternatives) => {
      const command = pickAudioCommand(alternatives);
      if (command === 'play') play();
      else if (command === 'pause') announceNow('Đã tạm dừng.');
      else announceNow('Chưa hiểu lệnh. Hãy bấm Nói lệnh rồi nói phát, bắt đầu hoặc tạm dừng.');
    },
  });
  const { cancel } = voice;

  // Mở màn: nạp chương đang nghe dở đúng vị trí.
  useEffect(() => {
    const resume = resumePoint(chapters, data.rows);
    load(resume.index, resume.position, autoplay && focusedRef.current);
    // Chỉ một lần khi mở màn: các lần sau người dùng tự chọn chương.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rời màn: dừng sách, giọng đọc và micro để không chồng tiếng. Ref giữ bản mới nhất của hàm dừng.
  const stopRef = useLatest(() => {
    cancel();
    pause();
    Speech.stop();
  });
  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      return () => {
        focusedRef.current = false;
        stopRef.current();
      };
    }, [stopRef]),
  );

  const withMicOff = (action: () => void) => () => {
    cancel();
    action();
  };

  const current = index === null ? undefined : chapters[index];

  return (
    <SafeAreaView style={styles.screen}>
      <FlatList
        data={chapters}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <AudioButton label="Quay lại" onPress={goBack} />
            <Text accessibilityRole="header" style={styles.heading}>{book.title}</Text>
            {book.author && <Text style={styles.meta}>{book.author}</Text>}
            {current && (
              <View style={styles.card}>
                <Text style={styles.title}>{current.title}</Text>
                <Text style={styles.meta}>
                  {formatTime(status.currentTime)} / {status.duration > 0 ? formatTime(status.duration) : '--:--'}
                  {!error && (!status.isLoaded || status.isBuffering) ? ' · Đang tải…' : ''}
                </Text>
                {error && (
                  <>
                    <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>
                    <AudioButton primary label="Thử lại" onPress={withMicOff(retry)} />
                  </>
                )}
              </View>
            )}
            <AudioButton primary label={status.playing ? 'Tạm dừng' : 'Phát'} onPress={withMicOff(status.playing ? pause : play)} />
            <View style={styles.row}>
              <View style={styles.cell}><AudioButton label={`Lùi ${SEEK_SECONDS} giây`} onPress={() => seekBy(-SEEK_SECONDS)} /></View>
              <View style={styles.cell}><AudioButton label={`Tới ${SEEK_SECONDS} giây`} onPress={() => seekBy(SEEK_SECONDS)} /></View>
            </View>
            <View style={styles.row}>
              <View style={styles.cell}>
                <AudioButton label="Bài trước" disabled={index === null || index === 0} onPress={withMicOff(() => select((index ?? 0) - 1))} />
              </View>
              <View style={styles.cell}>
                <AudioButton label="Bài sau" disabled={index === null || index >= chapters.length - 1} onPress={withMicOff(() => select((index ?? 0) + 1))} />
              </View>
            </View>
            <AudioButton label={`Tốc độ ${speed}x`} hint="Chạm để đổi tốc độ phát" onPress={cycleSpeed} />
            <AudioButton
              label={voice.listening ? 'Đang nghe… chạm để huỷ' : 'Nói lệnh'}
              hint="Nói phát, bắt đầu hoặc tạm dừng"
              onPress={() => void voice.toggle()}
            />
            {voice.micNeeded && (
              <MicPermissionCard micNeeded={voice.micNeeded} onRequest={() => void voice.requestMic()} onDismiss={voice.dismissMic} />
            )}
            <Text accessibilityRole="header" style={styles.section}>Danh sách chương</Text>
          </View>
        }
        ListEmptyComponent={<Text style={styles.meta}>Sách này chưa có chương nào.</Text>}
        renderItem={({ item, index: i }) => {
          const row = rows.find((r) => r.chapterId === item.id);
          const heard = row?.completed ? 'Đã nghe xong' : row && row.positionSeconds > 0 ? `Đã nghe đến ${formatTime(row.positionSeconds)}` : null;
          const active = i === index;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[item.title, active ? 'đang chọn' : null, heard].filter(Boolean).join(', ')}
              accessibilityState={{ selected: active }}
              onPress={withMicOff(() => (active ? play() : select(i)))}
              style={[styles.card, active && styles.cardActive]}
            >
              <Text style={styles.title}>{item.title}</Text>
              {heard && <Text style={styles.meta}>{heard}</Text>}
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f6fa' },
  center: { alignItems: 'stretch', justifyContent: 'center', gap: 12, padding: 20 },
  content: { padding: 20, gap: 10 },
  header: { gap: 12 },
  heading: { color: '#17365d', fontSize: 25, fontWeight: '700', lineHeight: 33 },
  section: { color: '#17365d', fontSize: 20, fontWeight: '700', marginTop: 8 },
  title: { color: '#17232e', fontSize: 19, fontWeight: '700', lineHeight: 26 },
  meta: { color: '#405565', fontSize: 16, lineHeight: 22 },
  card: { backgroundColor: '#fff', borderColor: '#d5dee8', borderWidth: 1, borderRadius: 10, padding: 14, gap: 6 },
  cardActive: { borderColor: '#175ba6', borderWidth: 2 },
  row: { flexDirection: 'row', gap: 12 },
  cell: { flex: 1 },
  error: { color: '#8a1c1c', fontSize: 17, lineHeight: 24 },
});
