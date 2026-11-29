import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { nihongoTheme } from '../theme/nihongo-theme';
import { ShibaAvatar } from './ShibaAvatar';
import {
  CoinKsIcon,
  CrownIcon,
  HomeNavIcon,
  LessonsNavIcon,
  PracticeNavIcon,
  ProfileNavIcon,
  SearchNavIcon,
} from './AppIcons';
import { useMembership } from '../features/membership/membership-store';

const MAIN_NAV = [
  { label: 'Trang chủ', Icon: HomeNavIcon, route: '/app' as const },
  { label: 'Luyện tập', Icon: PracticeNavIcon, route: '/practice' as const },
  { label: 'Tra cứu', Icon: SearchNavIcon, route: '/lookup' as const },
  { label: 'Bài học', Icon: LessonsNavIcon, route: '/lessons' as const },
  { label: 'Cá nhân', Icon: ProfileNavIcon, route: '/profile' as const },
];

const VOCAB_NAV = [
  { label: 'Flashcard & Quiz', route: '/practice/flashcard-quiz' as const },
  { label: 'Trung tâm Game', route: '/games' as const },
];

const QUICK_PRACTICE_NAV = [
  { label: 'Nghe & shadowing', route: '/practice/listening' as const },
  { label: 'Luyện nói AI', route: '/practice/speaking' as const },
  { label: 'Luyện đọc', route: '/practice/reading' as const },
  { label: 'Luyện viết', route: '/practice/writing' as const },
  { label: 'Ngữ pháp JLPT', route: '/practice/grammar' as const },
];

const MAIN_TAB_PATHS = new Set(['/', '/app', '/practice', '/lookup', '/lessons', '/profile']);

export function DesktopSidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const { tier, ksBalance } = useMembership();

  const tierLabel = tier === 'pro' ? 'PRO AI' : tier === 'plus' ? 'PLUS' : 'FREE';

  const isActive = (route: string) => {
    if (route === '/app') return pathname === '/' || pathname === '/app';
    if (route === '/practice') return pathname === '/practice';
    if (route === '/practice/flashcard-quiz') {
      return (
        pathname === route ||
        pathname.startsWith(`${route}/`) ||
        pathname === '/flashcards' ||
        pathname.startsWith('/flashcards/')
      );
    }
    return pathname === route || pathname.startsWith(`${route}/`);
  };

  const navigateIfNeeded = (route: Parameters<typeof router.push>[0]) => {
    const target = typeof route === 'string' ? route : '';
    if (target && pathname === target) return;
    if (target && MAIN_TAB_PATHS.has(target)) {
      router.navigate(route);
      return;
    }
    if (!MAIN_TAB_PATHS.has(pathname)) {
      router.replace(route);
      return;
    }
    router.push(route);
  };

  return (
    <View style={styles.sidebar}>
      <Pressable style={styles.brand} onPress={() => navigateIfNeeded('/app')}>
        <ShibaAvatar size={36} />
        <Text style={styles.brandText}>
          <Text style={styles.brandDark}>Kanji </Text>
          <Text style={styles.brandOrange}>Smart</Text>
        </Text>
      </Pressable>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <Text style={styles.sectionLabel}>KHÔNG GIAN HỌC TẬP</Text>
        <View style={styles.group}>
          {MAIN_NAV.map((item) => {
            const active = isActive(item.route);
            const IconComp = item.Icon;
            const iconColor = active ? nihongoTheme.colors.accentHover : nihongoTheme.colors.textPrimary;
            return (
              <Pressable
                key={item.route}
                style={({ pressed }) => [styles.navItem, active && styles.navItemActive, pressed && styles.itemPressed]}
                onPress={() => navigateIfNeeded(item.route)}
              >
                <View style={styles.navLeft}>
                  <View style={styles.navIconBox}>
                    <IconComp size={18} color={iconColor} active={active} />
                  </View>
                  <Text style={[styles.navText, active && styles.navTextActive]}>{item.label}</Text>
                </View>
                {active ? <View style={styles.activeDot} /> : null}
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>TỪ VỰNG</Text>
        <View style={styles.group}>
          {VOCAB_NAV.map((item) => {
            const active = isActive(item.route);
            return (
              <Pressable
                key={item.route}
                style={({ pressed }) => [styles.subNavItem, active && styles.navItemActive, pressed && styles.itemPressed]}
                onPress={() => navigateIfNeeded(item.route)}
              >
                <Text style={[styles.subNavText, active && styles.navTextActive]}>{item.label}</Text>
                {active ? <View style={styles.activeDot} /> : null}
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>LUYỆN NHANH</Text>
        <View style={styles.group}>
          {QUICK_PRACTICE_NAV.map((item) => {
            const active = isActive(item.route);
            return (
              <Pressable
                key={item.route}
                style={({ pressed }) => [styles.subNavItem, active && styles.navItemActive, pressed && styles.itemPressed]}
                onPress={() => navigateIfNeeded(item.route)}
              >
                <Text style={[styles.subNavText, active && styles.navTextActive]}>{item.label}</Text>
                {active ? <View style={styles.activeDot} /> : null}
              </Pressable>
            );
          })}
        </View>

        <Pressable
          style={({ pressed }) => [styles.billingCard, isActive('/billing') && styles.billingCardActive, pressed && styles.itemPressed]}
          onPress={() => navigateIfNeeded('/billing')}
        >
          <View style={styles.billingTop}>
            <View style={styles.billingBadgeRow}>
              <CrownIcon size={15} color={nihongoTheme.colors.warning} />
              <Text style={styles.billingTierText}>{tierLabel}</Text>
            </View>
            <View style={styles.billingKsRow}>
              <CoinKsIcon size={14} color={nihongoTheme.colors.warning} />
              <Text style={styles.billingKsText}>{ksBalance.toLocaleString('vi-VN')} KS</Text>
            </View>
          </View>
          <Text style={styles.billingSubText}>Gói cước &amp; Cửa hàng Xu KS →</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: 236,
    backgroundColor: nihongoTheme.colors.sidebarGlass,
    borderRightWidth: 1,
    borderRightColor: 'rgba(186, 214, 198, 0.65)',
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 20,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 6,
    marginBottom: 26,
  },
  brandText: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  brandDark: {
    color: nihongoTheme.colors.textPrimary,
  },
  brandOrange: {
    color: nihongoTheme.colors.accent,
  },
  scroll: {
    paddingBottom: 24,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: nihongoTheme.colors.textMuted,
    paddingHorizontal: 10,
    marginTop: 14,
    marginBottom: 8,
  },
  group: {
    gap: 4,
    marginBottom: 8,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 14,
    ...nihongoTheme.motion.pressable,
  },
  navItemActive: {
    backgroundColor: nihongoTheme.colors.accentSoft,
  },
  navLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  navIconBox: {
    width: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navText: {
    fontSize: 14,
    fontWeight: '600',
    color: nihongoTheme.colors.textPrimary,
  },
  navTextActive: {
    color: nihongoTheme.colors.accentHover,
    fontWeight: '700',
  },
  subNavItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    ...nihongoTheme.motion.pressable,
  },
  subNavText: {
    fontSize: 13,
    fontWeight: '600',
    color: nihongoTheme.colors.textSecondary,
  },
  itemPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: nihongoTheme.colors.highlight,
  },
  billingCard: {
    marginTop: 14,
    backgroundColor: nihongoTheme.colors.warningBg,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.warningBorder,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 5,
    ...nihongoTheme.motion.pressable,
  },
  billingCardActive: {
    borderColor: nihongoTheme.colors.warning,
  },
  billingTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  billingBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  billingTierText: {
    fontSize: 11,
    fontWeight: '800',
    color: nihongoTheme.colors.warningText,
  },
  billingKsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  billingKsText: {
    fontSize: 12,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  billingSubText: {
    fontSize: 12,
    fontWeight: '600',
    color: nihongoTheme.colors.textSecondary,
  },
});
