export type Profile = {
  id: string;
  fullName: string | null;
  email: string | null;
  role: 'user' | 'admin';
  status: 'active' | 'locked';
  readingSpeed: number;
};

type ApiResponse<T> = { data: T };
type ApiError = { message?: string };

const apiUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

export const isBackendConfigured = Boolean(apiUrl);

export async function getMyProfile(accessToken: string): Promise<Profile | null> {
  if (!apiUrl) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(`${apiUrl}/api/v1/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal,
    });
    const body = (await response.json()) as ApiResponse<Profile> | ApiError;
    if (!response.ok) {
      throw new Error('message' in body && body.message ? body.message : 'Backend từ chối yêu cầu');
    }
    return (body as ApiResponse<Profile>).data;
  } finally {
    clearTimeout(timeout);
  }
}
