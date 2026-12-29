import { useEffect, useState } from 'react';
import { Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { getLocalDocument, isLocalDocumentId, localImageUri, pageAnalyses, type LocalDocument } from '../lib/camera/localLibrary';
import type { ReaderElement } from '../lib/reader/types';
import { ZoomableView } from './ZoomableView';

/** Màu khung theo loại nội dung (như màn kết quả của doclayout/Scan). */
const BOX_COLOR: Record<ReaderElement['type'], string> = {
  title: '#1565c0',
  paragraph: '#2e7d32',
  formula: '#6a1b9a',
  table: '#e65100',
  figure: '#c62828',
  geometry: '#c62828',
};
const CURRENT_FILL = 'rgba(255, 214, 0, 0.35)';
const CURRENT_BORDER = '#ffb300';

type Props = {
  documentId: string;
  /** Trang đang đọc (trạng thái của màn đọc). Bỏ trống thì suy ra từ `current`, không có nữa thì trang 1. */
  pageNumber?: number;
  /** Phần tử đang đọc: tô vàng. */
  current?: ReaderElement | null;
  onZoomChange?: (zoomed: boolean) => void;
};

/**
 * Ảnh trang của tài liệu chụp (lưu trên máy) kèm khung bố cục từng phần tử, vùng đang đọc tô vàng; chụm hai ngón /
 * chạm hai lần để phóng to. Tài liệu PDF (trên server) không hiển thị gì. Thuần hình ảnh cho người nhìn thấy:
 * TalkBack bỏ qua (nội dung đã được đọc bằng giọng nói).
 */
export default function LocalPageView({ documentId, pageNumber: pageProp, current, onZoomChange }: Props) {
  const [doc, setDoc] = useState<LocalDocument | null>(null);
  /** Tỷ lệ rộng/cao ảnh của từng trang (theo số trang). */
  const [aspects, setAspects] = useState<Record<number, number>>({});
  const [width, setWidth] = useState(0);
  // Trang đang đọc: theo màn đọc; không có thì lấy từ mã phần tử (p<trang>-e<thứ tự>). Trang trống (current = null)
  // vẫn hiện đúng ảnh của trang đó.
  const pageNumber = pageProp ?? (current?.id ? Number(/^p(\d+)-/.exec(current.id)?.[1] ?? 1) : 1);

  useEffect(() => {
    if (!isLocalDocumentId(documentId)) return;
    let cancelled = false;
    getLocalDocument(documentId)
      .then((d) => {
        if (cancelled) return;
        setDoc(d);
        const known: Record<number, number> = {};
        for (const a of pageAnalyses(d)) known[a.pageNumber] = a.width / a.height;
        setAspects(known);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [documentId]);

  // Trang chưa có phân tích (tài liệu rất cũ): đo cỡ ảnh.
  useEffect(() => {
    if (!doc || aspects[pageNumber]) return;
    let cancelled = false;
    Image.getSize(
      localImageUri(doc, pageNumber),
      (w, h) => !cancelled && setAspects((prev) => ({ ...prev, [pageNumber]: w / h })),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [aspects, doc, pageNumber]);

  const aspect = aspects[pageNumber];
  if (!doc || !aspect) return null;

  const height = width > 0 ? width / aspect : 0;
  const page = doc.pages.find((p) => p.pageNumber === pageNumber) ?? doc.pages[0];

  return (
    <View
      style={styles.container}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {width > 0 && (
        <ZoomableView width={width} height={height} onZoomChange={onZoomChange}>
          <Image source={{ uri: localImageUri(doc, pageNumber) }} style={{ width, height }} resizeMode="stretch" />
          {page?.elements.map((el) => {
            const b = el.boundingBox;
            if (!b) return null;
            const active = current?.id === el.id;
            return (
              <View
                key={el.id}
                pointerEvents="none"
                style={[
                  styles.box,
                  { left: b.x * width, top: b.y * height, width: b.w * width, height: b.h * height },
                  active
                    ? { borderColor: CURRENT_BORDER, backgroundColor: CURRENT_FILL, borderWidth: 2.5 }
                    : { borderColor: BOX_COLOR[el.type] },
                ]}
              />
            );
          })}
        </ZoomableView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', borderRadius: 8, overflow: 'hidden', backgroundColor: '#eee' },
  box: { position: 'absolute', borderWidth: 1.2, borderRadius: 2 },
});
