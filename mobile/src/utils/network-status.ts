import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { libraryEndpoint } from '../library-source';

function getInitialOnlineState(): boolean {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  return true;
}

let currentOnline = getInitialOnlineState();
let inFlightCheck: Promise<boolean> | null = null;
const listeners = new Set<(online: boolean) => void>();

export function getIsOnlineSnapshot(): boolean {
  return currentOnline;
}

export function subscribeOnlineStatus(listener: (online: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyListeners(next: boolean) {
  if (currentOnline === next) return;
  currentOnline = next;
  listeners.forEach((cb) => cb(next));
}

function resolveHealthUrl(): string | null {
  const base = (libraryEndpoint || '').trim().replace(/\/+$/, '');
  if (!base) return null;
  return `${base.replace(/\/api$/i, '')}/health`;
}

export async function checkConnectivity(): Promise<boolean> {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false) {
    notifyListeners(false);
    return false;
  }

  const healthUrl = resolveHealthUrl();
  if (!healthUrl) {
    const fallback = Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator.onLine : true;
    notifyListeners(fallback);
    return fallback;
  }

  if (inFlightCheck) return inFlightCheck;

  inFlightCheck = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(healthUrl, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      const ok = res.ok;
      notifyListeners(ok);
      return ok;
    } catch {
      notifyListeners(false);
      return false;
    } finally {
      clearTimeout(timer);
      inFlightCheck = null;
    }
  })();

  return inFlightCheck;
}

export function useIsOnline() {
  const [isOnline, setIsOnline] = useState<boolean>(currentOnline);
  const [checking, setChecking] = useState<boolean>(false);

  const refresh = useCallback(async () => {
    setChecking(true);
    try {
      return await checkConnectivity();
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    setIsOnline(currentOnline);
    const onChange = (next: boolean) => setIsOnline(next);
    listeners.add(onChange);

    void checkConnectivity();

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void checkConnectivity();
      }
    });

    let removeWebListeners: (() => void) | undefined;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handleOnline = () => void checkConnectivity();
      const handleOffline = () => notifyListeners(false);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      removeWebListeners = () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }

    const intervalId = setInterval(() => {
      void checkConnectivity();
    }, 15000);

    return () => {
      listeners.delete(onChange);
      appSub.remove();
      removeWebListeners?.();
      clearInterval(intervalId);
    };
  }, []);

  return { isOnline, checking, refresh };
}
