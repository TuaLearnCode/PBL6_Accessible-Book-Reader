import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getMyProfile, isBackendConfigured, type Profile } from '../lib/api';
import { useAuth } from './AuthContext';

type ProfileContextValue = {
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  setProfile: (profile: Profile) => void;
};

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const accessToken = session?.access_token;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!accessToken || !isBackendConfigured) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setProfile(await getMyProfile(accessToken));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể tải hồ sơ');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setError(null);
      return;
    }
    void refresh();
    // Chỉ tải lại khi đổi người dùng; token tự làm mới không cần tải lại hồ sơ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const value = useMemo(() => ({ profile, loading, error, refresh, setProfile }), [profile, loading, error, refresh]);
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error('useProfile phải được dùng bên trong ProfileProvider');
  }
  return context;
}
