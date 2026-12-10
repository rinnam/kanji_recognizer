import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { AppShell } from '../src/components/AppShell';
import { ShibaAvatar } from '../src/components/ShibaAvatar';
import { nihongoTheme } from '../src/theme/nihongo-theme';
import { googleLoginApi, loginApi } from '../src/features/auth/auth-store';

if (Platform.OS !== 'web') {
  WebBrowser.maybeCompleteAuthSession();
}

const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || '';
const GOOGLE_ANDROID_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID?.trim() || '';
const ANDROID_CLIENT_PREFIX = GOOGLE_ANDROID_CLIENT_ID.replace(/\.apps\.googleusercontent\.com$/i, '');
const GOOGLE_ANDROID_REDIRECT_URI = ANDROID_CLIENT_PREFIX
  ? `com.googleusercontent.apps.${ANDROID_CLIENT_PREFIX}:/oauth2redirect/google`
  : undefined;

function hasWebOAuthTokenInUrl(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const rawHash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  const rawSearch = window.location.search.startsWith('?') ? window.location.search.slice(1) : '';
  const params = new URLSearchParams(rawHash || rawSearch);
  return Boolean(params.get('id_token') || params.get('access_token'));
}

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleRedirecting, setGoogleRedirecting] = useState<boolean>(() => hasWebOAuthTokenInUrl());

  const [googleRequest, googleResponse, promptGoogleLogin] = Google.useAuthRequest({
    webClientId: GOOGLE_WEB_CLIENT_ID || 'unconfigured',
    ...(GOOGLE_ANDROID_CLIENT_ID ? { androidClientId: GOOGLE_ANDROID_CLIENT_ID } : {}),
    ...(Platform.OS === 'android' && GOOGLE_ANDROID_REDIRECT_URI
      ? { redirectUri: GOOGLE_ANDROID_REDIRECT_URI }
      : {}),
  });

  // Web: bắt token từ URL hash khi Google redirect quay lại /login
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const rawHash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
    const rawSearch = window.location.search.startsWith('?') ? window.location.search.slice(1) : '';
    const params = new URLSearchParams(rawHash || rawSearch);
    const oauthError = params.get('error_description') || params.get('error');
    const idToken = params.get('id_token') ?? undefined;
    const accessToken = params.get('access_token') ?? undefined;

    if (!oauthError && !idToken && !accessToken) return;

    // Dọn URL cho sạch sau khi đọc token
    window.history.replaceState(null, '', window.location.pathname);

    if (oauthError) {
      setGoogleRedirecting(false);
      setError(`Đăng nhập Google thất bại: ${oauthError}`);
      return;
    }

    setError(null);
    setBusy(true);
    setGoogleRedirecting(true);
    void googleLoginApi({ idToken, accessToken })
      .then((session) => {
        router.replace(session.isNewUser ? '/onboarding' : '/app');
      })
      .catch((err) => {
        setGoogleRedirecting(false);
        setBusy(false);
        setError(err instanceof Error ? err.message : 'Đăng nhập Google thất bại.');
      });
  }, [router]);

  // Native (iOS / Android): xử lý response từ expo-auth-session
  useEffect(() => {
    if (Platform.OS === 'web' || !googleResponse) return;
    if (googleResponse.type === 'error') {
      setError(googleResponse.error?.message || 'Đăng nhập Google thất bại.');
      setBusy(false);
      return;
    }
    if (googleResponse.type !== 'success') {
      setBusy(false);
      return;
    }
    const idToken = googleResponse.authentication?.idToken ?? googleResponse.params?.id_token;
    const accessToken = googleResponse.authentication?.accessToken ?? googleResponse.params?.access_token;
    if (!idToken && !accessToken) {
      setError('Không nhận được token xác thực từ Google.');
      setBusy(false);
      return;
    }
    setError(null);
    setBusy(true);
    void googleLoginApi({ idToken, accessToken })
      .then((session) => {
        router.replace(session.isNewUser ? '/onboarding' : '/app');
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Đăng nhập Google thất bại.');
      })
      .finally(() => {
        setBusy(false);
      });
  }, [googleResponse, router]);

  const handleGooglePress = async () => {
    if (!GOOGLE_WEB_CLIENT_ID) {
      setError('Chưa cấu hình Google Client ID.');
      return;
    }
    setError(null);

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      setBusy(true);
      const redirectUri = `${window.location.origin}/login`;
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', GOOGLE_WEB_CLIENT_ID);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'token');
      authUrl.searchParams.set('scope', 'openid profile email');
      authUrl.searchParams.set('prompt', 'select_account');
      window.location.assign(authUrl.toString());
      return;
    }

    setBusy(true);
    try {
      const res = await promptGoogleLogin();
      if (res.type !== 'success') {
        setBusy(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không mở được cửa sổ Google.');
      setBusy(false);
    }
  };

  const handleLogin = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (!password) {
      setError('Vui lòng nhập mật khẩu.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await loginApi(trimmedEmail, password);
      router.replace('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setBusy(false);
    }
  };

  if (googleRedirecting) {
    return (
      <AppShell scroll contentStyle={styles.centerShell}>
        <View style={[styles.card, styles.redirectCard]}>
          <ShibaAvatar size={54} />
          <ActivityIndicator color={nihongoTheme.colors.accent} size="large" />
          <Text style={styles.redirectTitle}>Đang đăng nhập Google…</Text>
          <Text style={styles.subtitle}>Vui lòng đợi trong giây lát</Text>
        </View>
      </AppShell>
    );
  }

  return (
    <AppShell scroll contentStyle={styles.centerShell}>
      <View style={styles.card}>
        <View style={styles.brand}>
          <ShibaAvatar size={54} />
          <Text style={styles.title}>Đăng nhập Kanji Smart</Text>
          <Text style={styles.subtitle}>Đồng bộ dữ liệu học &amp; tham gia game đối kháng</Text>
        </View>

        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Email (vd: user1@gmail.com)"
          placeholderTextColor={nihongoTheme.colors.textMuted}
          autoCapitalize="none"
          keyboardType="email-address"
          style={styles.input}
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="Mật khẩu"
          placeholderTextColor={nihongoTheme.colors.textMuted}
          secureTextEntry
          onSubmitEditing={() => void handleLogin()}
          style={styles.input}
        />

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <Pressable style={styles.primaryBtn} onPress={() => void handleLogin()} disabled={busy}>
          <Text style={styles.primaryBtnText}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</Text>
        </Pressable>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>hoặc</Text>
          <View style={styles.dividerLine} />
        </View>

        <Pressable
          style={[
            styles.googleBtn,
            ((Platform.OS !== 'web' && !googleRequest) || busy) && styles.btnDisabled,
          ]}
          onPress={() => void handleGooglePress()}
          disabled={(Platform.OS !== 'web' && !googleRequest) || busy}
        >
          <Text style={styles.googleBtnText}>G  Tiếp tục với Google</Text>
        </Pressable>

        <Pressable style={styles.linkBtn} onPress={() => router.push('/register')}>
          <Text style={styles.linkText}>Chưa có tài khoản? Đăng ký ngay</Text>
        </Pressable>
      </View>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  centerShell: {
    flexGrow: 1,
    width: '100%',
    maxWidth: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 24,
    gap: 12,
    ...nihongoTheme.shadow.card,
  },
  brand: {
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  subtitle: {
    fontSize: 13,
    color: nihongoTheme.colors.textSecondary,
    textAlign: 'center',
  },
  input: {
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.button,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: nihongoTheme.colors.textPrimary,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: nihongoTheme.colors.dangerText,
  },
  primaryBtn: {
    backgroundColor: nihongoTheme.colors.accent,
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: nihongoTheme.colors.borderWarm,
  },
  dividerText: {
    fontSize: 12,
    color: nihongoTheme.colors.textMuted,
    fontWeight: '600',
  },
  googleBtn: {
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    borderRadius: nihongoTheme.radius.button,
    paddingVertical: 12,
    alignItems: 'center',
  },
  googleBtnText: {
    color: nihongoTheme.colors.textPrimary,
    fontWeight: '700',
    fontSize: 14,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  linkBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  linkText: {
    color: nihongoTheme.colors.accentHover,
    fontWeight: '700',
    fontSize: 13,
  },
  redirectCard: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 14,
  },
  redirectTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
});
