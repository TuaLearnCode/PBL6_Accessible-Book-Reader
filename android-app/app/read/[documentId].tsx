import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import LocalPageView from '../../components/LocalPageView';
import { useAuth } from '../../contexts/AuthContext';
import { useLatest } from '../../hooks/useLatest';
import { startQuestionFor, useReader } from '../../hooks/useReader';
import { useVoiceCommand } from '../../hooks/useVoiceCommand';
import type { ReadingController } from '../../lib/reader/ReadingController';
import type { ReaderElement } from '../../lib/reader/types';
import { announce } from '../../lib/voice/announcer';
import { MSG } from '../../lib/voice/messages';

const TYPE_LABEL: Record<ReaderElement['type'], string> = {
  title: 'Tiêu đề',
  paragraph: 'Đoạn văn',
  formula: 'Công thức',
  table: 'Bảng',
  figure: 'Hình',
  geometry: 'Hình học',
};

function ReaderButton({ label, hint, onPress, primary }: { label: string; hint?: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [styles.button, primary && styles.buttonPrimary, pressed && (primary ? styles.primaryPressed : styles.outlinePressed)]}
    >
      <Text style={[styles.buttonText, primary && styles.buttonTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

export default function ReaderScreen() {
  const { session, loading } = useAuth();
  const { documentId, fromLibrary } = useLocalSearchParams<{ documentId: string; fromLibrary?: string }>();

  if (loading) {
    return <SafeAreaView style={[styles.screen, styles.center]}><ActivityIndicator size="large" color="#175ba6" /></SafeAreaView>;
  }
  if (!session) return <Redirect href="/" />;
  if (!documentId) return <Redirect href="/(tabs)" />;
  return <Reader documentId={documentId} fromLibrary={fromLibrary === '1'} />;
}

/** Mã lỗi SpeechRecognizer nghĩa là người dùng chưa nói gì / không nghe rõ (đáng hỏi lại). */
const NOT_HEARD = new Set(['no-speech', 'speech-timeout', 'nomatch']);

function Reader({ documentId, fromLibrary }: { documentId: string; fromLibrary: boolean }) {
  const goHome = useCallback(() => router.replace('/(tabs)'), []);
  const { phase, detail, error, state, controller, runCommand, handleSpoken, awaitingStart, begin, startQuestion, checkingContent, contentNotice, startPage } =
    useReader(documentId, { onGoHome: goHome, fromLibrary });
  const awaitingRef = useLatest(awaitingStart);
  /** Số lần đã hỏi lại câu "bắt đầu đọc" vì không nghe rõ (tối đa 1). */
  const retriesRef = useRef(0);
  /** Gán sau khi có `voice` (retryStartQuestion cần gọi listen của chính hook đó). */
  const listenRef = useRef<(prompt?: string) => Promise<void>>(async () => undefined);

  /** Không nghe rõ câu trả lời: hỏi lại một lần, sau đó chờ người dùng bấm nút. */
  const retryStartQuestion = useCallback(() => {
    if (retriesRef.current < 1) {
      retriesRef.current += 1;
      void listenRef.current(MSG.startNotHeard);
    } else {
      announce(MSG.startDeclined);
    }
  }, []);

  const voice = useVoiceCommand({
    onTranscripts: (alternatives) => {
      const understood = handleSpoken(alternatives);
      if (!understood && awaitingRef.current) retryStartQuestion();
    },
    // Bấm Nói lệnh: dừng ngay tại câu đang đọc (không đọc "Đã tạm dừng" để micro mở nhanh).
    beforeListen: () => controller.current?.pause(true),
    onNoResult: (code) => {
      if (!awaitingRef.current || (code !== null && !NOT_HEARD.has(code))) return false;
      retryStartQuestion();
      return true;
    },
  });
  useEffect(() => {
    listenRef.current = voice.listen;
  }, [voice.listen]);
  // Kiểm tra một lần khi mở màn (module native + dịch vụ nhận dạng của Google).
  const [voiceAvailable] = useState(() => voice.isAvailable());
  const [command, setCommand] = useState('');
  const [commandMessage, setCommandMessage] = useState<string | null>(null);
  /** Đang phóng to ảnh trang: tắt cuộn để kéo ảnh. */
  const [zoomed, setZoomed] = useState(false);
  const c = (): ReadingController | null => controller.current;

  // Tài liệu sẵn sàng: hỏi "… đã xử lý xong, bạn có muốn bắt đầu đọc không?" rồi nghe câu trả lời.
  useEffect(() => {
    if (!awaitingStart) return;
    retriesRef.current = 0;
    if (voice.isAvailable()) void voice.listen(startQuestion);
    else announce(startQuestion.replace('Hãy nói bắt đầu.', 'Hãy bấm nút Bắt đầu đọc.'));
    // Chỉ hỏi một lần khi vào trạng thái chờ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [awaitingStart]);

  function submitCommand() {
    if (!command.trim()) return;
    const ok = runCommand(command);
    setCommandMessage(ok ? null : 'Chưa hiểu lệnh này. Ví dụ: trang sau, đọc công thức, mô tả hình, đọc bảng theo hàng.');
    if (ok) setCommand('');
  }

  if (phase === 'loading' || phase === 'processing') {
    const total = detail?.pageCount ?? 0;
    const done = detail?.pages.filter((p) => p.status === 'completed' || p.status === 'failed').length ?? 0;
    return (
      <SafeAreaView style={[styles.screen, styles.center]}>
        <ActivityIndicator size="large" color="#175ba6" />
        <Text accessibilityLiveRegion="polite" style={styles.processingText}>
          {phase === 'loading'
            ? 'Đang tải tài liệu…'
            : total > 0
              ? `Đang xử lý tài liệu: ${done} trên ${total} trang.`
              : 'Đang phân tích tài liệu. Vui lòng chờ trong giây lát.'}
        </Text>
        <ReaderButton label="Về trang chủ" hint="Tài liệu vẫn được xử lý, bạn có thể mở lại trong thư viện" onPress={goHome} />
      </SafeAreaView>
    );
  }

  if (checkingContent) {
    return (
      <SafeAreaView style={[styles.screen, styles.center]}>
        <ActivityIndicator size="large" color="#175ba6" />
        <Text accessibilityLiveRegion="polite" style={styles.processingText}>{MSG.checkingContent}</Text>
        <ReaderButton label="Về trang chủ" hint="Mở lại tài liệu trong thư viện khi muốn đọc" onPress={goHome} />
      </SafeAreaView>
    );
  }

  // Chưa có quyền micro (bấm Nói lệnh hoặc lúc hỏi "bắt đầu đọc"): màn xin quyền giống màn quyền camera.
  if (voice.micNeeded) {
    const blocked = voice.micNeeded === 'blocked';
    return (
      <SafeAreaView style={[styles.screen, styles.center]}>
        <Text accessibilityRole="header" style={styles.heading}>Cần quyền micro</Text>
        <Text style={styles.processingText}>
          {blocked
            ? 'Quyền micro đang bị tắt. Hãy mở Cài đặt, vào mục Quyền, chọn Micrô và bật Cho phép.'
            : 'Ứng dụng cần micro để nghe lệnh giọng nói của bạn, ví dụ: bắt đầu, đọc tiếp, trang sau, mô tả hình.'}
        </Text>
        <View style={styles.permissionButtons}>
          <ReaderButton
            primary
            label={blocked ? 'Mở cài đặt để cấp quyền' : 'Cấp quyền micro'}
            hint={blocked ? 'Mở phần cài đặt của ứng dụng' : 'Hiện hộp thoại xin quyền micro, hãy chọn Cho phép'}
            onPress={() => void voice.requestMic()}
          />
          <ReaderButton
            label="Dùng nút bấm thay giọng nói"
            hint="Quay lại màn đọc, điều khiển bằng các nút"
            onPress={voice.dismissMic}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (phase === 'failed') {
    return (
      <SafeAreaView style={[styles.screen, styles.center]}>
        <Text accessibilityLiveRegion="assertive" style={styles.error}>{error ?? 'Không thể đọc tài liệu này.'}</Text>
        <ReaderButton label="Về trang chủ" onPress={goHome} primary />
      </SafeAreaView>
    );
  }

  if (awaitingStart) {
    return (
      <SafeAreaView style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content} scrollEnabled={!zoomed}>
          <Text accessibilityRole="header" style={styles.heading} numberOfLines={2}>{detail?.title ?? 'Tài liệu'}</Text>
          {contentNotice && (
            <Text
              accessibilityLiveRegion="polite"
              style={contentNotice.unsafe ? styles.warning : styles.safeNotice}
            >
              {contentNotice.text}
            </Text>
          )}
          <Text accessibilityLiveRegion="polite" style={styles.question}>{startQuestionFor(detail?.sourceType)}</Text>
          <LocalPageView documentId={documentId} pageNumber={startPage} onZoomChange={setZoomed} />
          {!voiceAvailable && <Text style={styles.warning}>{MSG.recognizerMissing}</Text>}
          <ReaderButton primary label="Bắt đầu đọc" hint="Đọc tài liệu từ vị trí đã dừng lần trước" onPress={begin} />
          {voiceAvailable && (
            <ReaderButton
              label={voice.listening ? 'Đang nghe… chạm để huỷ' : 'Nói lệnh'}
              hint="Chạm hai lần rồi nói bắt đầu"
              onPress={() => void voice.toggle()}
            />
          )}
          {voice.heard && <Text accessibilityLiveRegion="polite" style={styles.meta}>Đã nghe: “{voice.heard}”</Text>}
          <ReaderButton label="Về trang chủ" onPress={goHome} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const status = state?.status ?? 'loading';
  const playing = status === 'playing';
  const current = state?.current ?? null;
  const currentText = current
    ? current.spokenText || current.text || current.figure?.description || current.table?.summary || ''
    : '';

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" scrollEnabled={!zoomed}>
        <Text accessibilityRole="header" style={styles.heading} numberOfLines={2}>{detail?.title ?? 'Tài liệu'}</Text>
        <Text accessibilityLiveRegion="polite" style={styles.meta}>
          Trang {state?.pageNumber ?? 1} / {state?.pageCount ?? detail?.pageCount ?? 1} · Tốc độ {(state?.rate ?? 1).toFixed(2)}×
          {status === 'finished' ? ' · Đã đọc xong' : playing ? ' · Đang đọc' : status === 'loading' ? ' · Đang tải' : ' · Tạm dừng'}
        </Text>
        {detail?.status === 'partial' && (
          <Text style={styles.warning}>Một số trang chưa đọc được; hệ thống sẽ báo khi gặp các trang đó.</Text>
        )}
        {state?.message && <Text accessibilityLiveRegion="assertive" style={styles.error}>{state.message}</Text>}
        {/* Tài liệu chụp: ảnh trang + khung bố cục, vùng đang đọc tô vàng (như màn kết quả của doclayout/Scan). */}
        <LocalPageView
          documentId={documentId}
          pageNumber={state?.pageNumber ?? startPage}
          current={current}
          onZoomChange={setZoomed}
        />

        <View style={styles.card} accessible accessibilityLabel={current ? `${TYPE_LABEL[current.type]}: ${currentText}` : 'Chưa có nội dung'}>
          <Text style={styles.cardType}>{current ? TYPE_LABEL[current.type] : '…'}</Text>
          <Text style={styles.cardText}>{currentText || 'Trang này chưa có nội dung để đọc.'}</Text>
        </View>

        {!voiceAvailable && <Text style={styles.warning}>{MSG.recognizerMissing}</Text>}
        <ReaderButton
          primary
          label={voice.listening ? 'Đang nghe… chạm để huỷ' : 'Nói lệnh'}
          hint="Dừng đọc ngay rồi nghe lệnh, ví dụ: đọc tiếp, câu sau, trang sau, đọc công thức, mô tả hình, về trang chủ. Nói trợ giúp để nghe danh sách lệnh."
          onPress={() => void voice.toggle()}
        />
        {voice.heard && <Text accessibilityLiveRegion="polite" style={styles.meta}>Đã nghe: “{voice.heard}”</Text>}

        <ReaderButton
          primary
          label={playing ? 'Tạm dừng' : status === 'finished' ? 'Đọc lại từ đầu' : 'Tiếp tục đọc'}
          onPress={() => (status === 'finished' ? void c()?.goToPage(1) : c()?.togglePlay())}
        />

        <View style={styles.row}>
          <View style={styles.cell}><ReaderButton label="Câu trước" onPress={() => c()?.prevSentence()} /></View>
          <View style={styles.cell}><ReaderButton label="Câu sau" onPress={() => c()?.nextSentence()} /></View>
        </View>
        <View style={styles.row}>
          <View style={styles.cell}><ReaderButton label="Đoạn trước" onPress={() => c()?.prevElement()} /></View>
          <View style={styles.cell}><ReaderButton label="Đoạn sau" onPress={() => c()?.nextElement()} /></View>
        </View>
        <View style={styles.row}>
          <View style={styles.cell}><ReaderButton label="Trang trước" onPress={() => void c()?.prevPage()} /></View>
          <View style={styles.cell}><ReaderButton label="Trang sau" onPress={() => void c()?.nextPage()} /></View>
        </View>
        <View style={styles.row}>
          <View style={styles.cell}><ReaderButton label="Đọc lại câu" onPress={() => c()?.repeatSentence()} /></View>
          <View style={styles.cell}><ReaderButton label="Đọc lại đoạn" onPress={() => c()?.repeatElement()} /></View>
        </View>

        <Text accessibilityRole="header" style={styles.section}>Nội dung đặc biệt</Text>
        <ReaderButton label="Đọc công thức" hint="Đọc lần lượt các công thức trên trang" onPress={() => c()?.readFormula()} />
        <ReaderButton label="Mô tả hình" hint="Nghe mô tả các hình và biểu đồ trên trang" onPress={() => c()?.describeFigure()} />
        <View style={styles.row}>
          <View style={styles.cell}><ReaderButton label="Bảng theo hàng" onPress={() => c()?.readTable('rows')} /></View>
          <View style={styles.cell}><ReaderButton label="Bảng theo cột" onPress={() => c()?.readTable('columns')} /></View>
        </View>
        <ReaderButton label="Mô tả tổng quát bảng" onPress={() => c()?.readTable('summary')} />
        <ReaderButton label="Tóm tắt trang" onPress={() => void c()?.summarizePage()} />

        <Text accessibilityRole="header" style={styles.section}>Tốc độ đọc</Text>
        <View style={styles.row}>
          <View style={styles.cell}><ReaderButton label="Chậm hơn" onPress={() => c()?.slower()} /></View>
          <View style={styles.cell}><ReaderButton label="Nhanh hơn" onPress={() => c()?.faster()} /></View>
        </View>

        <Text accessibilityRole="header" style={styles.section}>Gõ lệnh</Text>
        <TextInput
          accessibilityLabel="Ô nhập lệnh đọc"
          accessibilityHint="Ví dụ: trang sau, đọc công thức, đến trang 5"
          autoCapitalize="none"
          onChangeText={setCommand}
          onSubmitEditing={submitCommand}
          placeholder="Ví dụ: đến trang 5"
          returnKeyType="send"
          style={styles.input}
          value={command}
        />
        {commandMessage && <Text accessibilityLiveRegion="polite" style={styles.warning}>{commandMessage}</Text>}
        <ReaderButton label="Thực hiện lệnh" onPress={submitCommand} />

        <ReaderButton label="Về trang chủ" onPress={goHome} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f6fa' },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  permissionButtons: { alignSelf: 'stretch', gap: 12 },
  content: { padding: 20, paddingBottom: 40, gap: 12 },
  heading: { color: '#17365d', fontSize: 25, fontWeight: '700', lineHeight: 33 },
  meta: { color: '#405565', fontSize: 17 },
  processingText: { color: '#17232e', fontSize: 19, lineHeight: 27, textAlign: 'center' },
  question: { color: '#17232e', fontSize: 22, fontWeight: '600', lineHeight: 32 },
  safeNotice: { color: '#14532d', backgroundColor: '#dcfce7', borderRadius: 8, fontSize: 16, lineHeight: 22, padding: 12 },
  warning: { color: '#6a4b00', backgroundColor: '#fff4d6', borderRadius: 8, fontSize: 16, lineHeight: 22, padding: 12 },
  error: { color: '#8b1a1a', backgroundColor: '#fdecec', borderRadius: 8, fontSize: 17, lineHeight: 24, padding: 12 },
  card: { backgroundColor: '#ffffff', borderRadius: 14, elevation: 2, padding: 18 },
  cardType: { color: '#175ba6', fontSize: 15, fontWeight: '700', marginBottom: 6 },
  cardText: { color: '#17232e', fontSize: 21, lineHeight: 31 },
  section: { color: '#17365d', fontSize: 20, fontWeight: '700', marginTop: 12 },
  row: { flexDirection: 'row', gap: 12 },
  cell: { flex: 1 },
  button: { alignItems: 'center', borderColor: '#175ba6', borderRadius: 10, borderWidth: 2, justifyContent: 'center', minHeight: 60, paddingHorizontal: 12 },
  buttonPrimary: { backgroundColor: '#175ba6', minHeight: 76 },
  primaryPressed: { backgroundColor: '#10467f' },
  outlinePressed: { backgroundColor: '#e8f1fb' },
  buttonText: { color: '#17365d', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  buttonTextPrimary: { color: '#ffffff', fontSize: 22 },
  input: { backgroundColor: '#ffffff', borderColor: '#9db4cc', borderRadius: 10, borderWidth: 1, color: '#17232e', fontSize: 18, minHeight: 56, paddingHorizontal: 14 },
});
