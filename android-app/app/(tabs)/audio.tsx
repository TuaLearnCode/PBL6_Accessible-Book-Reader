import { router, useFocusEffect } from 'expo-router';
import * as Speech from 'expo-speech';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AudioButton from '../../components/AudioButton';
import MicPermissionCard from '../../components/MicPermissionCard';
import { useVoiceCommand } from '../../hooks/useVoiceCommand';
import type { Book } from '../../lib/audio/catalog';
import { pickAudioCommand, pickStartAnswer } from '../../lib/audio/commands';
import { fetchBooks, fetchRecentBookIds } from '../../lib/audio/library';
import { searchBooks, searchMessage, searchSpoken } from '../../lib/audio/search';
import { announce, announceNow } from '../../lib/voice/announcer';
import { MSG } from '../../lib/voice/messages';

type Search = { query: string; books: Book[]; message: string };

function openBook(book: Book) {
  router.push({ pathname: '/book/[bookId]', params: { bookId: book.id, autoplay: '1' } });
}

export default function AudioScreen() {
  const [books, setBooks] = useState<Book[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [search, setSearch] = useState<Search | null>(null);
  const [text, setText] = useState('');
  /** Sách đang được hỏi "bạn có muốn bắt đầu nghe không?". */
  const [pending, setPending] = useState<Book | null>(null);

  const load = useCallback(() => {
    setLoadError(null);
    fetchBooks().then(setBooks, (e: Error) => setLoadError(e.message));
    void fetchRecentBookIds().then(setRecentIds);
  }, []);

  function finishSearch(query: string, found: Book[]) {
    const message = searchMessage(query, found);
    setSearch({ query, books: found, message });
    setPending(found[0] ?? null);
    if (found.length > 0) ask(message);
    else announceNow(message);
  }

  /**
   * Hỏi "bạn có muốn bắt đầu nghe không?" rồi mở micro. Gọi được ngay trong onTranscripts: hook đã coi lần nghe trước
   * là xong, và chỉ mở micro sau khi đọc hết câu hỏi.
   */
  function ask(question: string) {
    Speech.stop();
    if (voice.isAvailable()) void voice.listen(question);
    else announce(question);
  }

  const voice = useVoiceCommand({
    onTranscripts: (alternatives) => {
      if (pending) {
        const answer = pickStartAnswer(alternatives);
        if (answer === 'yes') {
          setPending(null);
          openBook(pending);
          return;
        }
        if (answer === 'no') {
          setPending(null);
          announceNow('Khi muốn nghe, hãy bấm nút Nghe ở sách bạn chọn.');
          return;
        }
      }
      if (pickAudioCommand(alternatives)) {
        announceNow('Bạn hãy nói tên sách hoặc tên tác giả trước.');
        return;
      }
      if (!books) {
        announceNow('Danh sách sách chưa tải xong.');
        return;
      }
      const { books: found, query } = searchSpoken(books, alternatives);
      setText(query);
      finishSearch(query, found);
    },
    onNoResult: (code) => {
      if (code === null || code === 'no-speech' || code === 'speech-timeout' || code === 'nomatch') {
        announce('Chưa nghe rõ. Hãy bấm Nói lệnh và nói lại.');
        return true;
      }
      return false;
    },
  });
  const { cancel } = voice;

  useFocusEffect(
    useCallback(() => {
      load();
      // Rời tab: tắt giọng đọc và micro để không chồng tiếng với màn khác.
      return () => {
        cancel();
        Speech.stop();
        setPending(null);
      };
    }, [load, cancel]),
  );

  function submitText() {
    const query = text.trim();
    if (!query || !books) return;
    cancel();
    Speech.stop();
    finishSearch(query, searchBooks(books, query));
  }

  function clearSearch() {
    cancel();
    Speech.stop();
    setSearch(null);
    setPending(null);
    setText('');
  }

  // Sách đang nghe dở lên đầu.
  const ordered = useMemo(() => {
    const rank = (b: Book) => {
      const i = recentIds.indexOf(b.id);
      return i < 0 ? recentIds.length : i;
    };
    return [...(books ?? [])].sort((a, b) => rank(a) - rank(b));
  }, [books, recentIds]);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <FlatList
        data={search ? search.books : ordered}
        keyExtractor={(b) => b.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.heading}>Audio sách</Text>
            <AudioButton
              primary
              label={voice.listening ? 'Đang nghe… chạm để huỷ' : 'Nói lệnh'}
              hint="Nói tên sách hoặc tên tác giả. Được hỏi thì nói phát hoặc bắt đầu."
              onPress={() => void voice.toggle()}
            />
            {voice.micNeeded && (
              <MicPermissionCard micNeeded={voice.micNeeded} onRequest={() => void voice.requestMic()} onDismiss={voice.dismissMic} />
            )}
            {!voice.isAvailable() && <Text style={styles.warning}>{MSG.recognizerMissing}</Text>}
            <TextInput
              accessibilityLabel="Tìm sách theo tên sách hoặc tác giả"
              style={styles.input}
              value={text}
              onChangeText={setText}
              placeholder="Hoặc gõ tên sách, tác giả"
              placeholderTextColor="#6b7a86"
              returnKeyType="search"
              onSubmitEditing={submitText}
            />
            <View style={styles.row}>
              <View style={styles.cell}><AudioButton label="Tìm" onPress={submitText} /></View>
              {search && <View style={styles.cell}><AudioButton label="Xem tất cả" onPress={clearSearch} /></View>}
            </View>
            {voice.heard && <Text accessibilityLiveRegion="polite" style={styles.meta}>Đã nghe: “{voice.heard}”</Text>}
            {search && (
              <Text accessibilityLiveRegion="polite" style={search.books.length ? styles.found : styles.warning}>
                {search.message}
              </Text>
            )}
            {loadError && (
              <View style={styles.card}>
                <Text accessibilityLiveRegion="polite" style={styles.meta}>Không tải được danh sách sách: {loadError}</Text>
                <AudioButton primary label="Thử lại" onPress={load} />
              </View>
            )}
            {!books && !loadError && <ActivityIndicator size="large" color="#175ba6" />}
          </View>
        }
        ListEmptyComponent={
          books ? <Text style={styles.meta}>{search ? 'Không có sách nào để hiển thị.' : 'Chưa có sách nói nào.'}</Text> : undefined
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.title}>{item.title}</Text>
            {item.author && <Text style={styles.meta}>{item.author}</Text>}
            {recentIds.includes(item.id) && <Text style={styles.meta}>Đã nghe gần đây</Text>}
            <AudioButton primary label="Nghe" hint={item.title} onPress={() => openBook(item)} />
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f6fa' },
  content: { padding: 20, gap: 12 },
  header: { gap: 12 },
  heading: { color: '#17365d', fontSize: 25, fontWeight: '700', lineHeight: 33 },
  title: { color: '#17232e', fontSize: 20, fontWeight: '700', lineHeight: 28 },
  meta: { color: '#405565', fontSize: 16, lineHeight: 22 },
  card: { backgroundColor: '#fff', borderColor: '#d5dee8', borderWidth: 1, borderRadius: 10, padding: 14, gap: 8 },
  input: { backgroundColor: '#fff', borderColor: '#9fb3c8', borderWidth: 1, borderRadius: 8, color: '#17232e', fontSize: 18, minHeight: 52, paddingHorizontal: 12 },
  row: { flexDirection: 'row', gap: 12 },
  cell: { flex: 1 },
  found: { color: '#14532d', backgroundColor: '#dcfce7', borderRadius: 8, fontSize: 17, lineHeight: 24, padding: 12 },
  warning: { color: '#6a4b00', backgroundColor: '#fff4d6', borderRadius: 8, fontSize: 16, lineHeight: 22, padding: 12 },
});
