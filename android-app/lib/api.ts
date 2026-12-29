import { File } from 'expo-file-system';
import type { PageContent, PageStatus } from './reader/types';

export type Profile = {
  id: string;
  fullName: string | null;
  email: string | null;
  role: 'user' | 'admin';
  status: 'active' | 'locked';
  readingSpeed: number;
};

export type UpdateProfileInput = { fullName?: string; readingSpeed?: number };

export type DocumentSource = 'camera' | 'pdf';

export type DocumentSummary = {
  id: string;
  title: string;
  sourceType: DocumentSource;
  originalFileName: string | null;
  mimeType: string | null;
  status: 'uploaded' | 'processing' | 'completed' | 'failed' | 'partial';
  createdAt: string;
};

/** Kết quả upload PDF. pageId = null vì trang chỉ được tạo sau khi phân tích. */
export type UploadResult = {
  documentId: string;
  pageId: string | null;
  jobId: string;
  status: DocumentSummary['status'];
};

export type DocumentDetail = {
  id: string;
  title: string;
  sourceType: DocumentSource;
  status: DocumentSummary['status'];
  pageCount: number | null;
  pdfKind: 'text_layer' | 'scan' | 'mixed' | null;
  errorMessage: string | null;
  createdAt: string;
  pages: { id: string; pageNumber: number; status: PageStatus; errorMessage: string | null }[];
};

export type ReadingSession = {
  id: string;
  documentId: string;
  status: 'reading' | 'paused' | 'completed';
  readingSeconds: number;
  position: { pageNumber: number | null; elementId: string | null; sentenceIndex: number; speed: number } | null;
};

export type UpdatePositionInput = {
  pageNumber?: number;
  elementId?: string | null;
  sentenceIndex?: number;
  speed?: number;
  status?: ReadingSession['status'];
  /** Số giây đã đọc kể từ lần lưu trước (Backend cộng dồn thành tổng thời gian đọc). */
  readingSecondsDelta?: number;
};

/** Một tài liệu đã đọc: vị trí cuối cùng, tổng thời gian đọc, lần đọc gần nhất. */
export type ReadingHistoryItem = {
  documentId: string;
  sessionId: string;
  title: string;
  documentStatus: DocumentSummary['status'];
  status: ReadingSession['status'];
  pageNumber: number | null;
  elementId: string | null;
  sentenceIndex: number | null;
  readingSeconds: number;
  lastAccessedAt: string;
};

export type UploadFile = { uri: string; name: string; mimeType: string };

type ApiResponse<T> = { data: T };
type ApiError = { message?: string; errors?: { message?: string }[] };

const apiUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

export const isBackendConfigured = Boolean(apiUrl);

async function request<T>(path: string, accessToken: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${apiUrl}${path}`, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${accessToken}`, "ngrok-skip-browser-warning": "1"},
      signal: controller.signal,
    });
    let body: ApiResponse<T> | ApiError | null = null;
    try {
      body = (await response.json()) as ApiResponse<T> | ApiError;
    } catch {
      body = null;
    }
    if (!response.ok) {
      const error = body as ApiError | null;
      throw new Error(error?.errors?.[0]?.message || error?.message || 'Backend từ chối yêu cầu');
    }
    return (body as ApiResponse<T>).data;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Kết nối máy chủ quá thời gian chờ');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getMyProfile(accessToken: string): Promise<Profile | null> {
  if (!apiUrl) {
    return null;
  }
  return request<Profile>('/api/v1/me', accessToken);
}

export async function updateMyProfile(accessToken: string, input: UpdateProfileInput): Promise<Profile> {
  if (!apiUrl) {
    throw new Error('Chưa cấu hình EXPO_PUBLIC_API_URL');
  }
  return request<Profile>('/api/v1/me', accessToken, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

/**
 * Tải PDF lên Backend để AI service phân tích. Camera-mode không dùng hàm này: ảnh chụp được nhận dạng
 * và lưu ngay trên máy (lib/camera).
 */
export async function uploadPdf(accessToken: string, file: UploadFile): Promise<UploadResult> {
  if (!apiUrl) {
    throw new Error('Chưa cấu hình EXPO_PUBLIC_API_URL');
  }
  const form = new FormData();
  // fetch toàn cục của Expo (expo/fetch) không nhận đối tượng {uri, name, type} kiểu React Native
  // mà cần Blob/File, nên dùng File của expo-file-system để đọc tệp cục bộ.
  form.append('file', new File(file.uri));
  form.append('sourceType', 'pdf');
  return request<UploadResult>('/api/v1/documents', accessToken, { method: 'POST', body: form }, 120_000);
}

function requireApiUrl(): void {
  if (!apiUrl) {
    throw new Error('Chưa cấu hình EXPO_PUBLIC_API_URL');
  }
}

export async function listDocuments(accessToken: string): Promise<DocumentSummary[]> {
  requireApiUrl();
  return request<DocumentSummary[]>('/api/v1/documents', accessToken);
}

export async function getDocument(accessToken: string, documentId: string): Promise<DocumentDetail> {
  requireApiUrl();
  return request<DocumentDetail>(`/api/v1/documents/${documentId}`, accessToken);
}

export async function getPage(accessToken: string, documentId: string, pageNumber: number): Promise<PageContent> {
  requireApiUrl();
  return request<PageContent>(`/api/v1/documents/${documentId}/pages/${pageNumber}`, accessToken, {}, 20_000);
}

export type VisionKind = 'figure' | 'chart' | 'formula' | 'table';

export type VisionDescription = { text: string | null; latex: string | null; spokenText: string | null };

/**
 * Gửi ảnh cắt một vùng (hình, biểu đồ, công thức, bảng) của trang chụp để AI (OpenAI, qua Backend →
 * AI service) mô tả bằng tiếng Việt. Ảnh không được lưu trên máy chủ.
 */
export async function describeImage(
  accessToken: string,
  kind: VisionKind,
  jpegBase64: string,
): Promise<VisionDescription> {
  requireApiUrl();
  return request<VisionDescription>('/api/v1/vision/describe', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, imageBase64: jpegBase64 }),
  }, 45_000);
}

/** Kết luận kiểm tra nội dung một đoạn văn bản (TextCNN trong ai-service). */
export type ModerationResult = {
  label: 'CLEAN' | 'PROFANITY_VENTING' | 'HATE_SPEECH' | 'SELF_HARM_CRISIS';
  confidence: number;
  /** Nhãn khác CLEAN và độ tin cậy đạt ngưỡng của ai-service. */
  flagged: boolean;
};

/** Kiểm tra nội dung các đoạn văn bản sau OCR/đọc PDF (tối đa 200 đoạn); kết quả cùng thứ tự đầu vào. */
export async function classifyTexts(accessToken: string, texts: string[]): Promise<ModerationResult[]> {
  requireApiUrl();
  const response = await request<{ results: ModerationResult[] }>('/api/v1/moderation/classify', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ texts }),
  }, 20_000);
  return response.results;
}

/** Tóm tắt trang (Backend gọi AI và cache lại), có thể mất vài chục giây lần đầu. */
export async function summarizePage(accessToken: string, documentId: string, pageNumber: number): Promise<string> {
  requireApiUrl();
  const result = await request<{ summary: string }>(
    `/api/v1/documents/${documentId}/pages/${pageNumber}/summary`,
    accessToken,
    { method: 'POST' },
    90_000,
  );
  return result.summary;
}

export async function startReadingSession(accessToken: string, documentId: string): Promise<ReadingSession> {
  requireApiUrl();
  return request<ReadingSession>('/api/v1/reading-sessions', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentId }),
  });
}

export async function updateReadingPosition(
  accessToken: string,
  sessionId: string,
  input: UpdatePositionInput,
): Promise<ReadingSession> {
  requireApiUrl();
  return request<ReadingSession>(`/api/v1/reading-sessions/${sessionId}/position`, accessToken, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export async function getReadingHistory(accessToken: string): Promise<ReadingHistoryItem[]> {
  requireApiUrl();
  return request<ReadingHistoryItem[]>('/api/v1/reading-history', accessToken);
}

/** Ghi lịch sử lệnh điều khiển đọc (gõ hoặc giọng nói) của phiên đọc. */
export async function logReadingCommand(
  accessToken: string,
  sessionId: string,
  entry: { command: string; recognizedText: string; success: boolean },
): Promise<void> {
  requireApiUrl();
  await request<unknown>(`/api/v1/reading-sessions/${sessionId}/commands`, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...entry, recognizedText: entry.recognizedText.slice(0, 500) }),
  });
}
