/**
 * Kho tài liệu camera-mode trên máy: mỗi tài liệu là một thư mục trong bộ nhớ riêng của ứng dụng
 * (Paths.document/camera-docs/<id>/) gồm ảnh trang đã xử lý, document.json (nội dung đã nhận dạng, kết quả
 * phân tích bố cục, mô tả ChatGPT của từng vùng, vị trí đọc) và ảnh cắt `crop-<trang>-<vùng>.jpg` của những vùng chưa
 * mô tả được (để mô tả lại khi có mạng). Không gửi lên Backend.
 */
import { Directory, File, Paths } from 'expo-file-system';
import type { VisionKind } from '../api';
import type { PageContent } from '../reader/types';
import type { PageLayoutInput } from './structure';

export const LOCAL_ID_PREFIX = 'local-';

export type LocalReadingState = {
  status: 'reading' | 'paused' | 'completed';
  pageNumber: number | null;
  elementId: string | null;
  sentenceIndex: number;
  speed: number | null;
  readingSeconds: number;
  lastAccessedAt: string;
};

/** Mô tả ChatGPT (qua server) của một vùng hình / biểu đồ / công thức / bảng, lưu cùng tài liệu. */
export type StoredVision = {
  /** Trang chứa vùng (tài liệu cũ một trang không có: trang 1). */
  pageNumber?: number;
  /** Chỉ số vùng trong `regions` của phân tích trang đó. */
  regionIndex: number;
  /** Nhãn bố cục của vùng (image, chart, formula, table...). */
  label: string;
  kind: VisionKind;
  /** described: đã có mô tả; pending: chưa mô tả được (mất mạng, lỗi API, chưa đăng nhập) - đang đọc mô tả tạm. */
  status: 'described' | 'pending';
  /** Mô tả (hình/biểu đồ), câu tổng quan (bảng). */
  text: string | null;
  /** LaTeX của công thức. */
  latex: string | null;
  /** Câu đọc của công thức. */
  spokenText: string | null;
  describedAt: string | null;
  /** Ảnh cắt giữ lại để mô tả lại (chỉ khi pending; xoá khi đã mô tả). */
  cropFile: string | null;
};

/** Kết quả phân tích trang (bố cục + chữ + lưới bảng) để dựng lại trang khi có thêm mô tả, không cần OCR lại. */
export type StoredPageAnalysis = Omit<PageLayoutInput, 'descriptions'> & { pageNumber: number };

/** Mô tả cần lưu khi tạo tài liệu; vùng pending kèm ảnh cắt (base64) để mô tả lại sau. */
export type StoredVisionInput = Omit<StoredVision, 'cropFile'> & { jpegBase64?: string | null };

export type LocalDocument = {
  id: string;
  title: string;
  createdAt: string;
  /** Tên tệp ảnh trang 1 trong thư mục tài liệu (tài liệu cũ chỉ có trường này). */
  imageFile: string;
  /** Tên tệp ảnh của từng trang theo thứ tự (tài liệu nhiều trang). */
  pageImages?: string[];
  pages: PageContent[];
  /** Thông tin nhận dạng (để hiển thị/gỡ lỗi). */
  ocr: { ms: number; lines: number; cropped: boolean; regions?: number; undescribed?: number };
  /** Phân tích của trang 1 (tài liệu một trang; tài liệu rất cũ không có: không dựng lại được). */
  analysis?: StoredPageAnalysis;
  /** Phân tích của từng trang (tài liệu nhiều trang). */
  analyses?: StoredPageAnalysis[];
  /** Mô tả ChatGPT theo từng vùng (tài liệu cũ không có). */
  vision?: StoredVision[];
  reading: LocalReadingState | null;
};

const DOC_FILE = 'document.json';

function root(): Directory {
  const dir = new Directory(Paths.document, 'camera-docs');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export function isLocalDocumentId(id: string): boolean {
  return id.startsWith(LOCAL_ID_PREFIX);
}

function assertLocalId(id: string): void {
  // id được dùng làm tên thư mục: chỉ cho phép ký tự an toàn.
  if (!/^local-[a-z0-9-]+$/.test(id)) throw new Error('Mã tài liệu trên máy không hợp lệ');
}

function docDir(id: string): Directory {
  assertLocalId(id);
  return new Directory(root(), id);
}

function newId(): string {
  return `${LOCAL_ID_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Tên mặc định: đầu trang (tiêu đề hoặc câu đầu), không có thì theo thời điểm chụp. */
function titleFor(page: PageContent, createdAt: Date): string {
  const first = page.elements.find((e) => e.type === 'title' && e.text?.trim()) ?? page.elements.find((e) => e.text?.trim());
  const text = first?.text?.replace(/\s+/g, ' ').trim();
  if (text) return text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `Trang chụp ${pad(createdAt.getDate())}/${pad(createdAt.getMonth() + 1)}/${createdAt.getFullYear()} ${pad(createdAt.getHours())}:${pad(createdAt.getMinutes())}`;
}

async function writeDoc(doc: LocalDocument): Promise<void> {
  const file = new File(docDir(doc.id), DOC_FILE);
  if (!file.exists) file.create({ intermediates: true });
  await file.write(JSON.stringify(doc));
}

async function readDoc(id: string): Promise<LocalDocument> {
  const file = new File(docDir(id), DOC_FILE);
  if (!file.exists) throw new Error('Không tìm thấy tài liệu trên máy');
  return JSON.parse(await file.text()) as LocalDocument;
}

/** Một trang cần lưu: ảnh, nội dung đã dựng, phân tích và mô tả các vùng. */
export type CameraPageInput = {
  imageUri: string;
  buildPage: (pageId: string) => PageContent;
  analysis?: StoredPageAnalysis;
  vision?: StoredVisionInput[];
};

/** Lưu các trang vừa nhận dạng (theo thứ tự) thành một tài liệu mới; ảnh nguồn được chép vào thư mục tài liệu. */
export async function saveCameraDocument(input: { pages: CameraPageInput[]; ocr: LocalDocument['ocr'] }): Promise<LocalDocument> {
  if (input.pages.length === 0) throw new Error('Không có trang nào để lưu');
  const id = newId();
  const dir = docDir(id);
  dir.create({ intermediates: true, idempotent: true });
  try {
    const now = new Date();
    const pages: PageContent[] = [];
    const pageImages: string[] = [];
    const analyses: StoredPageAnalysis[] = [];
    const vision: StoredVision[] = [];
    for (const [index, item] of input.pages.entries()) {
      const pageNumber = index + 1;
      const imageFile = `page-${pageNumber}.jpg`;
      await new File(item.imageUri).copy(new File(dir, imageFile));
      pageImages.push(imageFile);
      pages.push(item.buildPage(`${id}-p${pageNumber}`));
      if (item.analysis) analyses.push({ ...item.analysis, pageNumber });
      for (const { jpegBase64, ...entry } of item.vision ?? []) {
        let cropFile: string | null = null;
        if (entry.status === 'pending' && jpegBase64) {
          cropFile = cropFileName(pageNumber, entry.regionIndex);
          const crop = new File(dir, cropFile);
          crop.create({ overwrite: true });
          await crop.write(jpegBase64, { encoding: 'base64' });
        }
        vision.push({ ...entry, pageNumber, cropFile });
      }
    }
    const doc: LocalDocument = {
      id,
      title: titleFor(pages[0], now),
      createdAt: now.toISOString(),
      imageFile: pageImages[0],
      pageImages,
      pages,
      ocr: input.ocr,
      analysis: analyses.find((a) => a.pageNumber === 1),
      analyses,
      vision,
      reading: null,
    };
    await writeDoc(doc);
    return doc;
  } catch (e) {
    if (dir.exists) dir.delete();
    throw e;
  }
}

/** Tên tệp ảnh của một trang (tài liệu cũ chỉ có `imageFile` cho trang 1). */
export function pageImageFile(doc: Pick<LocalDocument, 'imageFile' | 'pageImages'>, pageNumber: number): string {
  return doc.pageImages?.[pageNumber - 1] ?? doc.imageFile;
}

/** Phân tích của mọi trang (tài liệu một trang chỉ có `analysis`). */
export function pageAnalyses(doc: Pick<LocalDocument, 'analysis' | 'analyses'>): StoredPageAnalysis[] {
  return doc.analyses ?? (doc.analysis ? [doc.analysis] : []);
}

/** Đường dẫn ảnh trang đã lưu của tài liệu trên máy (để hiển thị). */
export function localImageUri(doc: LocalDocument, pageNumber = 1): string {
  return new File(docDir(doc.id), pageImageFile(doc, pageNumber)).uri;
}

export async function getLocalDocument(id: string): Promise<LocalDocument> {
  return readDoc(id);
}

/** Mọi tài liệu trên máy, mới nhất trước. Tài liệu hỏng (thiếu/lỗi JSON) bị bỏ qua. */
export async function listLocalDocuments(): Promise<LocalDocument[]> {
  const docs: LocalDocument[] = [];
  for (const entry of root().list()) {
    if (!(entry instanceof Directory) || !isLocalDocumentId(entry.name)) continue;
    try {
      docs.push(await readDoc(entry.name));
    } catch {
      // bỏ qua thư mục dở dang
    }
  }
  return docs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deleteLocalDocument(id: string): Promise<void> {
  const dir = docDir(id);
  if (dir.exists) dir.delete();
}

function cropFileName(pageNumber: number, regionIndex: number): string {
  return `crop-${pageNumber}-${regionIndex}.jpg`;
}

/** Tên ảnh cắt hợp lệ: `crop-<trang>-<vùng>.jpg` (hoặc `crop-<vùng>.jpg` của tài liệu cũ một trang). */
const CROP_FILE = /^crop-\d+(-\d+)?\.jpg$/;

/** Ảnh cắt (base64) của một vùng chưa mô tả. */
export async function readLocalCrop(id: string, cropFile: string): Promise<string> {
  if (!CROP_FILE.test(cropFile)) throw new Error('Tên ảnh cắt không hợp lệ');
  return new File(docDir(id), cropFile).base64();
}

// Ghi nối tiếp theo từng tài liệu để các lần ghi liên tiếp (vị trí đọc, mô tả mới) không ghi đè lẫn nhau.
const queues = new Map<string, Promise<unknown>>();

/** Đọc - sửa - ghi document.json, tuần tự theo tài liệu. `update` sửa trực tiếp `doc` và trả kết quả tuỳ ý. */
export function mutateLocalDocument<R>(id: string, update: (doc: LocalDocument) => R | Promise<R>): Promise<R> {
  const previous = queues.get(id) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(async () => {
      const doc = await readDoc(id);
      const result = await update(doc);
      await writeDoc(doc);
      return result;
    });
  queues.set(id, next);
  void next.finally(() => {
    if (queues.get(id) === next) queues.delete(id);
  }).catch(() => undefined);
  return next;
}

/** Cập nhật trạng thái đọc (đọc - sửa - ghi, tuần tự theo tài liệu). */
export function updateLocalReading(
  id: string,
  update: (current: LocalReadingState | null) => LocalReadingState,
): Promise<LocalReadingState> {
  return mutateLocalDocument(id, (doc) => {
    doc.reading = update(doc.reading);
    return doc.reading;
  });
}

/** Xoá ảnh cắt của một vùng đã mô tả xong. */
export function deleteLocalCrop(id: string, cropFile: string): void {
  if (!CROP_FILE.test(cropFile)) return;
  const file = new File(docDir(id), cropFile);
  if (file.exists) file.delete();
}
