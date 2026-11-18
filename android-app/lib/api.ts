import { File } from 'expo-file-system';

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

export type CameraUploadResult = {
  documentId: string;
  pageId: string;
  jobId: string;
  status: DocumentSummary['status'];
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

export async function uploadDocument(
  accessToken: string,
  file: UploadFile,
  sourceType: DocumentSource,
): Promise<DocumentSummary | CameraUploadResult> {
  if (!apiUrl) {
    throw new Error('Chưa cấu hình EXPO_PUBLIC_API_URL');
  }
  const form = new FormData();
  // fetch toàn cục của Expo (expo/fetch) không nhận đối tượng {uri, name, type} kiểu React Native
  // mà cần Blob/File, nên dùng File của expo-file-system để đọc tệp cục bộ.
  form.append('file', new File(file.uri));
  form.append('sourceType', sourceType);
  return request<DocumentSummary | CameraUploadResult>('/api/v1/documents', accessToken, { method: 'POST', body: form }, 120_000);
}
