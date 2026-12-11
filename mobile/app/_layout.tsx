import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, useWindowDimensions, View, type ImageSourcePropType } from 'react-native';
import { DefaultTheme, Stack, ThemeProvider, usePathname, useRootNavigationState, useRouter } from 'expo-router';
import { AntiAfkPromptModal } from '../src/components/AntiAfkPromptModal';
import { DESKTOP_BREAKPOINT } from '../src/components/AppShell';
import { DesktopSidebar } from '../src/components/DesktopSidebar';
import { FloatingBottomDock } from '../src/components/FloatingBottomDock';
import { FloatingUtilityDock } from '../src/components/FloatingUtilityDock';
import { nihongoTheme } from '../src/theme/nihongo-theme';
import kyotoSakuraBg from '../assets/kyoto-sakura-bg.jpg';

const kyotoBgSource: ImageSourcePropType =
  typeof kyotoSakuraBg === 'string'
    ? { uri: kyotoSakuraBg }
    : (kyotoSakuraBg as unknown as ImageSourcePropType);
import {
  getCachedAdminSession,
  getCachedAuthSession,
  readAdminSession,
  readAuthSession,
  refreshAdminAuthMe,
  refreshAuthMe,
  subscribeAdminSession,
  subscribeAuthSession,
  type AuthSession,
} from '../src/features/auth/auth-store';
import { DEFAULT_PROFILE, readLearningProfile } from '../src/features/profile/profile-store';
import {
  markStudyInteraction,
  useGlobalStudyTimer,
} from '../src/features/study-tracker/use-study-tracker';
import { initOfflineAutoSync } from '../src/features/sync/offline-sync';
import { stopSpeakingJapanese } from '../src/utils/speak-japanese';

const LEARNER_NAV_THEME = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: 'transparent',
  },
};

const ADMIN_NAV_THEME = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: '#F4F7F5',
  },
};

const PROFILE_REFRESH_PATHS = new Set(['/app', '/profile', '/plan', '/onboarding']);

function isSameSession(a: AuthSession | null, b: AuthSession | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.accessToken === b.accessToken &&
    a.portal === b.portal &&
    a.user.id === b.user.id &&
    a.user.role === b.user.role &&
    a.user.displayName === b.user.displayName &&
    a.user.email === b.user.email
  );
}

export default function RootLayout() {
  const pathname = usePathname();
  const router = useRouter();
  const rootNavState = useRootNavigationState();
  const [checked, setChecked] = useState(false);
  const [learnerSession, setLearnerSession] = useState<AuthSession | null>(
    () => getCachedAuthSession(),
  );
  const [adminSession, setAdminSession] = useState<AuthSession | null>(
    () => getCachedAdminSession(),
  );
  const [dailyMinutes, setDailyMinutes] = useState(DEFAULT_PROFILE.dailyMinutes);
  const profileLoadedRef = useRef(false);

  const isLearnerAuthPage = pathname === '/login' || pathname === '/register';
  const isOnboardingPage = pathname === '/onboarding';
  const isAdminLoginPage = pathname === '/admin/login';
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');

  const needsAdminRedirect =
    checked &&
    isAdminRoute &&
    ((!adminSession && !isAdminLoginPage) || (Boolean(adminSession) && isAdminLoginPage));
  const needsLearnerRedirect = checked && !isAdminRoute && !learnerSession && !isLearnerAuthPage;

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title = isAdminRoute ? 'Kanji Smart · Quản trị' : 'Kanji Smart';
    }
  }, [isAdminRoute]);

  useEffect(() => {
    stopSpeakingJapanese();
  }, [pathname]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }
    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopSpeakingJapanese();
      }
    };
    const handlePageHide = () => {
      stopSpeakingJapanese();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  useEffect(() => {
    const unsubSync = initOfflineAutoSync();
    const unsubLearner = subscribeAuthSession((s) =>
      setLearnerSession((prev) => (isSameSession(prev, s) ? prev : s)),
    );
    const unsubAdmin = subscribeAdminSession((s) =>
      setAdminSession((prev) => (isSameSession(prev, s) ? prev : s)),
    );
    return () => {
      unsubSync();
      unsubLearner();
      unsubAdmin();
    };
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [localLearner, localAdmin] = await Promise.all([
        readAuthSession(),
        readAdminSession(),
      ]);
      if (!active) return;
      setLearnerSession((prev) => (isSameSession(prev, localLearner) ? prev : localLearner));
      setAdminSession((prev) => (isSameSession(prev, localAdmin) ? prev : localAdmin));
      const [freshLearner, freshAdmin] = await Promise.all([
        localLearner ? refreshAuthMe() : Promise.resolve(null),
        localAdmin ? refreshAdminAuthMe() : Promise.resolve(null),
      ]);
      if (!active) return;
      setLearnerSession((prev) => (isSameSession(prev, freshLearner) ? prev : freshLearner));
      setAdminSession((prev) => (isSameSession(prev, freshAdmin) ? prev : freshAdmin));
      if (freshLearner && !profileLoadedRef.current) {
        profileLoadedRef.current = true;
        void readLearningProfile().then((p) => {
          if (active) {
            setDailyMinutes((prev) => (prev === p.dailyMinutes ? prev : p.dailyMinutes));
          }
        });
      }
      setChecked(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (isAdminRoute) {
      if (!getCachedAdminSession()) {
        void readAdminSession().then((s) => {
          if (active) setAdminSession((prev) => (isSameSession(prev, s) ? prev : s));
        });
      }
    } else {
      const cachedLearner = getCachedAuthSession();
      if (!cachedLearner) {
        void readAuthSession().then((s) => {
          if (!active) return;
          setLearnerSession((prev) => (isSameSession(prev, s) ? prev : s));
          if (s && (!profileLoadedRef.current || PROFILE_REFRESH_PATHS.has(pathname))) {
            profileLoadedRef.current = true;
            void readLearningProfile().then((p) => {
              if (active) {
                setDailyMinutes((prev) => (prev === p.dailyMinutes ? prev : p.dailyMinutes));
              }
            });
          }
        });
      } else if (!profileLoadedRef.current || PROFILE_REFRESH_PATHS.has(pathname)) {
        profileLoadedRef.current = true;
        void readLearningProfile().then((p) => {
          if (active) {
            setDailyMinutes((prev) => (prev === p.dailyMinutes ? prev : p.dailyMinutes));
          }
        });
      }
    }
    return () => {
      active = false;
    };
  }, [isAdminRoute, pathname]);

  useEffect(() => {
    if (!checked || !rootNavState?.key) return;
    if (isAdminRoute) {
      if (!adminSession && !isAdminLoginPage) {
        router.replace('/admin/login');
        return;
      }
      if (adminSession && isAdminLoginPage) {
        router.replace('/admin');
      }
      return;
    }
    if (!learnerSession && !isLearnerAuthPage) {
      router.replace('/login');
    }
  }, [
    adminSession,
    checked,
    isAdminLoginPage,
    isAdminRoute,
    isLearnerAuthPage,
    learnerSession,
    rootNavState?.key,
    router,
  ]);

  useGlobalStudyTimer({
    enabled:
      checked &&
      Boolean(learnerSession) &&
      !isLearnerAuthPage &&
      !isOnboardingPage &&
      !isAdminRoute,
    pathname,
    goalSeconds: Math.max(1, dailyMinutes) * 60,
  });

  const { width } = useWindowDimensions();
  const isDesktop = width >= DESKTOP_BREAKPOINT;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const styleId = 'ks-smooth-motion-style';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      styleEl.textContent = [
        'html, body { scroll-behavior: smooth; }',
        '[role="button"], [role="tab"], [tabindex="0"]:not(input):not(textarea) {',
        '  transition-property: background-color, border-color, color, opacity, box-shadow;',
        '  transition-duration: 160ms;',
        '  transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);',
        '}',
        '@media (prefers-reduced-motion: reduce) {',
        '  *, *::before, *::after {',
        '    animation-duration: 0.01ms !important;',
        '    transition-duration: 0.01ms !important;',
        '    scroll-behavior: auto !important;',
        '  }',
        '}',
      ].join('\n');
      document.head.appendChild(styleEl);
    }
    return () => {
      styleEl?.remove();
    };
  }, []);

  const showLearnerChrome =
    checked &&
    Boolean(learnerSession) &&
    !isLearnerAuthPage &&
    !isOnboardingPage &&
    !isAdminRoute;
  const showDesktopSidebar = showLearnerChrome && isDesktop;
  const showScenicBackdrop = !isAdminRoute;

  return (
    <View style={[styles.root, isAdminRoute && styles.rootAdmin]} onTouchStart={markStudyInteraction}>
      {showScenicBackdrop ? (
        <View pointerEvents="none" style={styles.bgLayer}>
          <Image source={kyotoBgSource} resizeMode="cover" fadeDuration={0} style={styles.scenicBgImage} />
        </View>
      ) : null}

      <View style={styles.shellRow}>
        {showDesktopSidebar ? <DesktopSidebar /> : null}

        <View style={styles.contentArea}>
          <ThemeProvider value={isAdminRoute ? ADMIN_NAV_THEME : LEARNER_NAV_THEME}>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: 'transparent' },
                animation: Platform.OS === 'web' ? 'fade' : 'none',
                animationDuration: Platform.OS === 'web' ? 180 : 0,
              }}
            />
          </ThemeProvider>
          {!checked || needsAdminRedirect || needsLearnerRedirect ? (
            <View style={styles.authGateOverlay} />
          ) : null}
        </View>
      </View>

      {showLearnerChrome ? <FloatingBottomDock /> : null}
      {showLearnerChrome ? <FloatingUtilityDock /> : null}
      {showLearnerChrome ? <AntiAfkPromptModal /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#E6F3EE',
    overflow: 'hidden',
  },
  rootAdmin: {
    backgroundColor: '#F4F7F5',
  },
  bgLayer: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  scenicBgImage: {
    width: '100%',
    height: '100%',
    opacity: 1,
  },
  shellRow: {
    flex: 1,
    flexDirection: 'row',
    zIndex: 1,
  },
  contentArea: {
    flex: 1,
    overflow: 'hidden',
  },
  authGateOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: nihongoTheme.colors.bgWarm,
    zIndex: 50,
  },
});