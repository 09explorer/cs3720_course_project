import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as api from './api';

const AuthContext = createContext(null);
const TOKEN_KEY = 'auth_token';
const native = Platform.OS !== 'web';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const activeSession = useRef(null);
  const [isLoading, setIsLoading] = useState(true);
  const [restoreError, setRestoreError] = useState(null);

  const applySession = useCallback((next) => {
    activeSession.current = next;
    setSession(next);
  }, []);

  const restoreSession = useCallback(async () => {
    setIsLoading(true);
    setRestoreError(null);
    try {
      const token = native ? await SecureStore.getItemAsync(TOKEN_KEY) : null;
      if (!token) return;
      try {
        const user = await api.getMe(token);
        applySession({ user, token });
      } catch (error) {
        if (error.status !== 401) throw error;
        await SecureStore.deleteItemAsync(TOKEN_KEY);
      }
    } catch (error) {
      setRestoreError(error.message);
    } finally {
      setIsLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  const signIn = async (request) => {
    const { user, access_token: token } = await request;
    if (native) await SecureStore.setItemAsync(TOKEN_KEY, token);
    applySession({ user, token });
  };

  const logout = async () => {
    if (native) await SecureStore.deleteItemAsync(TOKEN_KEY);
    applySession(null);
  };

  const paths = useMemo(() => session && api.createPathClient(session.token, () => {
    if (activeSession.current !== session) return;
    applySession(null);
    if (native) {
      setIsLoading(true);
      SecureStore.deleteItemAsync(TOKEN_KEY)
        .catch((error) => setRestoreError(error.message))
        .finally(() => setIsLoading(false));
    }
  }), [session, applySession]);

  return (
    <AuthContext.Provider value={{
      user: session?.user ?? null,
      token: session?.token ?? null,
      isLoading,
      restoreError,
      restoreSession,
      login: (...args) => signIn(api.login(...args)),
      register: (...args) => signIn(api.register(...args)),
      logout,
      paths,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
