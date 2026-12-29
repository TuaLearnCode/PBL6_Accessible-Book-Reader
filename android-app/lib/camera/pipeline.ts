/**
 * Luồng camera-mode thống nhất (dây chuyền của doclayout/Scan chạy native):
 *   1. detect trang (docdetect_v3 + Tracker, màn quét) -> chụp
 *   2. nắn phẳng (đối chiếu khung Tracker) + dựng thẳng (PP-LCNet doc_ori) + bản "Rõ chữ"
 *   3. bố cục (PP-DocLayout-M) + nhận dạng chữ tiếng Việt (Tesseract, khử bóng) + lưới bảng
 *   4. ảnh cắt hình/biểu đồ/công thức/bảng -> server -> OpenAI mô tả
 *   5. ghép đoạn, tách câu (compose.ts) + dựng nội dung theo thứ tự xuất hiện (structure.ts) -> lưu trên máy -> đọc.
 * Ảnh trang gốc không rời khỏi máy.
 */
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';
import { DocScan, type PageAnalysis, type PreprocessResult } from '../../modules/docscan';
import { describeImage, isBackendConfigured } from '../api';
import {
  deleteLocalCrop,
  getLocalDocument,
  mutateLocalDocument,
  readLocalCrop,
  pageAnalyses,
  saveCameraDocument,
  type CameraPageInput,
  type LocalDocument,
  type StoredPageAnalysis,
} from './localLibrary';
import { buildStructuredPage, kindOfLabel, type OcrLine, type VisionResult } from './structure';
import { applyVisionResults, descriptionsOf, pendingVision, VISION_KIND, visionEntry, visionKey, visionPage } from './visionStore';

/**
 * Cạnh dài tối đa của ảnh chụp trước khi nắn. Độ phân giải quyết định độ chính xác của Tesseract (doclayout/Scan đo:
 * trang rộng 700 px sai ký tự tới 10%, 1350 px còn ≤ 0,5%), nên chỉ thu nhỏ ảnh quá lớn; bản nắn ra ≤ 2400 px.
 */
const MAX_SIDE = 4096;

/** Áp dụng hướng EXIF và giới hạn kích thước; trả JPEG trong cache. */
async function normalize(uri: string): Promise<string> {
  const oriented = await manipulateAsync(uri, [], { compress: 0.95, format: SaveFormat.JPEG });
  if (Math.max(oriented.width, oriented.height) <= MAX_SIDE) return oriented.uri;
  const resize = oriented.width >= oriented.height ? { width: MAX_SIDE } : { height: MAX_SIDE };
  const resized = await manipulateAsync(oriented.uri, [{ resize }], { compress: 0.92, format: SaveFormat.JPEG });
  discardPreparedImage({ uri: oriented.uri, enhancedUri: null });
  return resized.uri;
}

/** Khung Tracker lúc chụp: 8 số chuẩn hoá (TL, TR, BR, BL) trên khung phân tích có tỉ lệ rộng/cao `aspect`. */
export type CaptureHint = { corners: number[]; aspect: number };

/**
 * Bước chụp: xoay đúng chiều EXIF, detect lại trang (đối chiếu khung Tracker nếu có), nắn phẳng, dựng thẳng theo
 * hướng trang và tạo bản "Rõ chữ". Không thấy trang thì giữ nguyên ảnh (vẫn dựng thẳng).
 */
export async function preparePageImage(uri: string, hint?: CaptureHint | null): Promise<PreprocessResult> {
  const normalized = await normalize(uri);
  const stamp = Date.now();
  const output = new File(Paths.cache, `trang-${stamp}.jpg`).uri;
  const enhancedUri = new File(Paths.cache, `trang-${stamp}-ro-chu.jpg`).uri;
  try {
    return await DocScan.preprocessPhoto(normalized, output, {
      enhancedUri,
      hint: hint?.corners ?? null,
      hintAspect: hint?.aspect ?? null,
    });
  } finally {
    // Bản trung gian (xoay EXIF / thu nhỏ) chỉ dùng cho bước này; ảnh vào là của nơi gọi nên giữ nguyên.
    if (normalized !== uri) discardPreparedImage({ uri: normalized, enhancedUri: null });
  }
}

/** Xoá các file tạm của một lần chụp bị bỏ (chụp lại). Lỗi xoá chỉ ghi log. */
export function discardPreparedImage(result: Pick<PreprocessResult, 'uri' | 'enhancedUri'>): void {
  for (const uri of [result.uri, result.enhancedUri]) {
    if (!uri) continue;
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch (e) {
      console.warn('[camera] Không xoá được ảnh tạm', uri, e);
    }
  }
}

export type ProcessStage = 'preparing' | 'analyzing' | 'describing' | 'saving';

export type ProcessOptions = {
  /** Ảnh đã được cắt sẵn (vừa chụp từ màn quét) thì bỏ qua bước tìm trang. */
  alreadyPrepared?: boolean;
  /** Token đăng nhập để gửi ảnh cắt (hình, biểu đồ, công thức, bảng) lên server mô tả; null = không gửi. */
  accessToken?: string | null;
  /** `page` / `total`: trang đang xử lý (đếm từ 1) trên tổng số ảnh. */
  onStage?: (stage: ProcessStage, page: number, total: number) => void;
};

export type ProcessResult = {
  document: LocalDocument;
  /** Số vùng cần mô tả nhưng server không mô tả được (mất mạng, lỗi API) - đã dùng mô tả tạm. */
  undescribed: number;
  /** Số ảnh không nhận ra nội dung nên bị bỏ (chỉ khi các ảnh khác có nội dung). */
  skipped: number;
};

/** Số ảnh gửi lên server cùng lúc. */
const VISION_CONCURRENCY = 3;

/** Chạy các tác vụ với số lượng song song giới hạn, giữ thứ tự kết quả. */
async function mapLimited<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Gửi một ảnh cắt lên server (→ OpenAI); lỗi trả undefined (dùng mô tả tạm). */
async function describeOne(accessToken: string, label: string, jpegBase64: string): Promise<VisionResult | undefined> {
  try {
    return await describeImage(accessToken, VISION_KIND[label], jpegBase64);
  } catch (e) {
    console.warn('[camera] Không mô tả được vùng', label, e instanceof Error ? e.message : e);
    return undefined;
  }
}

/** Mô tả các vùng cần mô tả bằng AI phía server; trả bản ghi lưu cho từng vùng (lỗi → pending + ảnh cắt). */
async function describeRegions(analysis: PageAnalysis, accessToken: string | null | undefined) {
  const crops = analysis.crops.filter((c) => VISION_KIND[c.label]);
  const canSend = Boolean(accessToken) && isBackendConfigured;
  const results = await mapLimited(crops, VISION_CONCURRENCY, (crop) =>
    canSend ? describeOne(accessToken!, crop.label, crop.jpegBase64) : Promise.resolve(undefined));
  const now = new Date();
  const vision = crops.map((crop, i) => visionEntry(crop, results[i], now));
  return { vision, failed: vision.filter((v) => v.status === 'pending').length };
}

const NO_CONTENT = 'Không nhận ra nội dung nào trên ảnh. Hãy chụp lại gần hơn, đủ sáng và giữ chắc tay.';

/**
 * Nhận dạng các ảnh trang (theo thứ tự) và lưu thành một tài liệu nhiều trang trên máy: cắt trang → bố cục + OCR
 * (trên máy) → mô tả hình/biểu đồ/công thức/bảng (server) → dựng nội dung theo thứ tự xuất hiện → lưu (kèm mô tả
 * ChatGPT và kết quả phân tích để dựng lại trang khi mô tả bổ sung). Ảnh không nhận ra gì thì bỏ qua; mọi ảnh đều
 * trống thì báo lỗi.
 */
export async function processCameraImages(uris: string[], options: ProcessOptions = {}): Promise<ProcessResult> {
  if (uris.length === 0) throw new Error('Chưa có ảnh trang nào.');
  const total = uris.length;
  const pages: CameraPageInput[] = [];
  let ms = 0;
  let lineCount = 0;
  let regionCount = 0;
  let failed = 0;
  let allCropped = true;
  for (const [index, uri] of uris.entries()) {
    const page = index + 1;
    let imageUri = uri;
    let cropped = Boolean(options.alreadyPrepared);
    if (!options.alreadyPrepared) {
      options.onStage?.('preparing', page, total);
      const prepared = await preparePageImage(uri);
      imageUri = prepared.uri;
      cropped = prepared.cropped;
    }
    options.onStage?.('analyzing', page, total);
    const analysis = await DocScan.analyzePage(imageUri);
    const lines: OcrLine[] = analysis.lines;
    const hasContent = lines.length > 0 || analysis.regions.some((r) => kindOfLabel(r.label) !== null);
    if (!hasContent) continue;
    if (analysis.crops.length > 0) options.onStage?.('describing', page, total);
    const described = await describeRegions(analysis, options.accessToken);
    failed += described.failed;
    ms += analysis.ms;
    lineCount += lines.length;
    regionCount += analysis.regions.length;
    allCropped &&= cropped;
    const pageNumber = pages.length + 1; // số trang trong tài liệu (bỏ qua ảnh trống)
    const stored: StoredPageAnalysis = {
      pageNumber,
      width: analysis.width,
      height: analysis.height,
      regions: analysis.regions,
      lines,
      tables: analysis.tables,
    };
    const descriptions = descriptionsOf(described.vision.map((v) => ({ ...v, cropFile: null })));
    pages.push({
      imageUri,
      buildPage: (pageId) => buildStructuredPage({ ...stored, descriptions }, pageNumber, pageId),
      analysis: stored,
      vision: described.vision,
    });
  }
  if (pages.length === 0) throw new Error(NO_CONTENT);
  options.onStage?.('saving', total, total);
  const document = await saveCameraDocument({
    pages,
    ocr: { ms: Math.round(ms), lines: lineCount, cropped: allCropped, regions: regionCount, undescribed: failed },
  });
  return { document, undescribed: failed, skipped: total - pages.length };
}

/** Một ảnh trang (camera hệ thống, thư viện ảnh). */
export function processCameraImage(uri: string, options: ProcessOptions = {}): Promise<ProcessResult> {
  return processCameraImages([uri], options);
}

const describing = new Set<string>();

/**
 * Mô tả lại các vùng của tài liệu trên máy chưa có mô tả ChatGPT (lúc chụp mất mạng / lỗi API / chưa đăng nhập),
 * lưu mô tả mới và dựng lại trang từ kết quả phân tích đã lưu (không OCR lại). Trả số vùng vừa mô tả được.
 */
export async function describePendingRegions(documentId: string, accessToken: string | null | undefined): Promise<number> {
  if (!accessToken || !isBackendConfigured || describing.has(documentId)) return 0;
  describing.add(documentId);
  try {
    const doc = await getLocalDocument(documentId);
    const pending = pendingVision(doc.vision);
    if (pageAnalyses(doc).length === 0 || pending.length === 0) return 0;
    const results = new Map<string, VisionResult>();
    await mapLimited(pending, VISION_CONCURRENCY, async (v) => {
      const base64 = await readLocalCrop(documentId, v.cropFile!).catch(() => null);
      const r = base64 ? await describeOne(accessToken, v.label, base64) : undefined;
      if (r) results.set(visionKey(v), r);
    });
    if (results.size === 0) return 0;
    // Chỉ dựng lại những trang vừa có thêm mô tả.
    const touched = new Set(pending.filter((v) => results.has(visionKey(v))).map(visionPage));
    const freed = await mutateLocalDocument(documentId, (current) => {
      const analyses = pageAnalyses(current);
      if (!current.vision || analyses.length === 0) return [];
      const files = applyVisionResults(current.vision, results, new Date());
      current.pages = current.pages.map((page) => {
        const analysis = analyses.find((a) => a.pageNumber === page.pageNumber);
        if (!analysis || !touched.has(page.pageNumber)) return page;
        const descriptions = descriptionsOf(current.vision, page.pageNumber);
        return buildStructuredPage({ ...analysis, descriptions }, page.pageNumber, page.pageId);
      });
      current.ocr = { ...current.ocr, undescribed: pendingVision(current.vision).length };
      return files;
    });
    freed.forEach((f) => deleteLocalCrop(documentId, f));
    return results.size;
  } finally {
    describing.delete(documentId);
  }
}
