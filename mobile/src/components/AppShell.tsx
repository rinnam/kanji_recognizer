import React, { useCallback, useRef } from 'react';
import { Animated, Easing, Platform, ScrollView, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, usePathname } from 'expo-router';
import { nihongoTheme } from '../theme/nihongo-theme';

interface AppShellProps {
  children: React.ReactNode;
  scroll?: boolean;
  contentStyle?: ViewStyle;
}

export const DESKTOP_BREAKPOINT = 960;

export function AppShell({ children, scroll = true, contentStyle }: AppShellProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const isAuthPage = pathname === '/login' || pathname === '/register';
  const isStandalonePage = isAuthPage || pathname === '/onboarding';
  const isDesktop = width >= DESKTOP_BREAKPOINT && !isStandalonePage;

  const enableMotion = Platform.OS === 'web';
  const scrollRef = useRef(scroll);
  scrollRef.current = scroll;
  const fadeAnim = useRef(new Animated.Value(enableMotion ? 0 : 1)).current;
  const slideAnim = useRef(new Animated.Value(enableMotion && scroll ? 4 : 0)).current;
  const hasAnimatedInRef = useRef(false);
  const wasBlurredRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (!enableMotion) return;
      if (!hasAnimatedInRef.current) {
        hasAnimatedInRef.current = true;
        wasBlurredRef.current = false;
        fadeAnim.stopAnimation();
        slideAnim.stopAnimation();
        Animated.parallel([
          Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 160,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(slideAnim, {
            toValue: 0,
            duration: 160,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start();
      } else if (wasBlurredRef.current) {
        wasBlurredRef.current = false;
        fadeAnim.stopAnimation();
        slideAnim.stopAnimation();
        fadeAnim.setValue(0.72);
        slideAnim.setValue(scrollRef.current ? 3 : 0);
        Animated.parallel([
          Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 140,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(slideAnim, {
            toValue: 0,
            duration: 140,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start();
      }

      return () => {
        wasBlurredRef.current = true;
        fadeAnim.stopAnimation();
        slideAnim.stopAnimation();
      };
    }, [enableMotion, fadeAnim, slideAnim]),
  );

  const mobileBottomPad = !isDesktop ? Math.max(40, insets.bottom + 28) : 48;
  const nonScrollPad: ViewStyle | undefined = !isDesktop
    ? {
        paddingTop: 10,
        paddingHorizontal: 12,
        paddingBottom: Math.max(12, insets.bottom + 8),
      }
    : undefined;

  const animatedMotionStyle = enableMotion
    ? {
        opacity: fadeAnim,
        transform: [{ translateY: slideAnim }],
      }
    : undefined;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <View style={styles.shellRow}>
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={
              isAuthPage
                ? [styles.authScrollContent, contentStyle]
                : [
                    styles.scrollContent,
                    isDesktop ? styles.scrollContentDesktop : styles.scrollContentMobile,
                    !isDesktop && { paddingBottom: mobileBottomPad },
                    contentStyle,
                  ]
            }
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={Platform.OS !== 'web'}
          >
            <Animated.View style={[styles.container, isAuthPage && styles.authContainer, animatedMotionStyle]}>
              {children}
            </Animated.View>
          </ScrollView>
        ) : (
          <View style={styles.flex}>
            <Animated.View style={[styles.flex, styles.container, nonScrollPad, contentStyle, animatedMotionStyle]}>
              {children}
            </Animated.View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  shellRow: {
    flex: 1,
    flexDirection: 'row',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 18,
  },
  scrollContentMobile: {
    paddingTop: 12,
    paddingHorizontal: 14,
    paddingBottom: 28,
  },
  scrollContentDesktop: {
    paddingHorizontal: 40,
    paddingBottom: 48,
  },
  container: {
    width: '100%',
    maxWidth: nihongoTheme.layout.maxWidth,
    alignSelf: 'center',
  },
  authScrollContent: {
    flexGrow: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  authContainer: {
    maxWidth: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
