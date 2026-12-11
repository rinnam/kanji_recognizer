import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppShell } from '../../src/components/AppShell';
import { TopHeader } from '../../src/components/TopHeader';
import {
  ChevronRightIcon,
  CoinKsIcon,
  GrammarSkillIcon,
  HeadphonesSkillIcon,
  LessonsNavIcon,
  LockClosedIcon,
  PracticeNavIcon,
  ReadingSkillIcon,
  SpeakingSkillIcon,
  TrophyArenaIcon,
  WritingSkillIcon,
} from '../../src/components/AppIcons';
import { nihongoTheme } from '../../src/theme/nihongo-theme';
import { useIsMobilePhone } from '../../src/utils/device';
import { useIsOnline } from '../../src/utils/network-status';

const VOCAB_SHORTCUTS = [
  {
    key: 'lessons',
    title: 'Bài học từ vựng',
    desc: 'Theo cấp độ JLPT',
    Icon: LessonsNavIcon,
    iconBg: nihongoTheme.colors.accentSoft,
    iconColor: nihongoTheme.colors.accentHover,
    route: '/lessons' as const,
  },
  {
    key: 'flashcard-quiz',
    title: 'Flashcard & Quiz',
    desc: 'Ôn tập SRS mỗi ngày',
    Icon: PracticeNavIcon,
    iconBg: nihongoTheme.colors.highlightSoft,
    iconColor: nihongoTheme.colors.highlightHover,
    route: '/practice/flashcard-quiz' as const,
  },
];

const GAME_HUB = {
  title: 'Trung tâm Game',
  desc: 'Sushi · Boss · Xếp câu ★ · Blitz',
  route: '/games' as const,
};

const CORE_SKILLS = [
  {
    key: 'listening',
    title: 'Nghe',
    desc: 'Luyện nghe & Shadowing',
    Icon: HeadphonesSkillIcon,
    iconBg: nihongoTheme.colors.infoBg,
    iconColor: nihongoTheme.colors.infoText,
    route: '/practice/listening' as const,
  },
  {
    key: 'speaking',
    title: 'Nói',
    desc: 'Hội thoại & Phỏng vấn AI',
    Icon: SpeakingSkillIcon,
    iconBg: nihongoTheme.colors.highlightSoft,
    iconColor: nihongoTheme.colors.highlightHover,
    route: '/practice/speaking' as const,
  },
  {
    key: 'reading',
    title: 'Đọc',
    desc: 'Thư viện bài đọc JLPT',
    Icon: ReadingSkillIcon,
    iconBg: nihongoTheme.colors.accentSoft,
    iconColor: nihongoTheme.colors.accentHover,
    route: '/practice/reading' as const,
  },
  {
    key: 'writing',
    title: 'Viết',
    desc: 'Luyện viết & sửa kính ngữ AI',
    Icon: WritingSkillIcon,
    iconBg: nihongoTheme.colors.indigoBg,
    iconColor: nihongoTheme.colors.indigoText,
    route: '/practice/writing' as const,
  },
];

const GRAMMAR_SKILL = {
  key: 'grammar',
  title: 'Ngữ pháp',
  desc: 'JLPT N5–N1 & Game ★',
  desktopDesc: 'Thư viện mẫu câu JLPT N5–N1 & Game Xếp câu ★',
  Icon: GrammarSkillIcon,
  iconBg: nihongoTheme.colors.warningBg,
  iconColor: nihongoTheme.colors.warningText,
  route: '/practice/grammar' as const,
};

const MOBILE_ACTIVE_SKILLS = [
  CORE_SKILLS[0],
  CORE_SKILLS[2],
  CORE_SKILLS[3],
  GRAMMAR_SKILL,
];

export default function PracticeScreen() {
  const router = useRouter();
  const isPhone = useIsMobilePhone();
  const { isOnline } = useIsOnline();
  const [phoneLockNotice, setPhoneLockNotice] = useState(false);

  const renderSkillTile = (skill: (typeof MOBILE_ACTIVE_SKILLS)[number]) => {
    const SkillIcon = skill.Icon;
    const disabledOffline = !isOnline && skill.key !== 'grammar';
    return (
      <Pressable
        key={skill.key}
        disabled={disabledOffline}
        style={({ pressed }) => [
          styles.skillCard,
          isPhone ? styles.skillCardPhone : styles.skillCardDesktop,
          disabledOffline && styles.offlineDisabledCard,
          pressed && !disabledOffline && styles.cardPressed,
        ]}
        onPress={() => router.push(skill.route)}
      >
        <View style={[styles.iconCircle, { backgroundColor: skill.iconBg }]}>
          <SkillIcon size={22} color={skill.iconColor} />
        </View>
        <Text style={styles.skillTitle}>{skill.title}</Text>
        <Text style={styles.skillDesc}>{disabledOffline ? 'Cần kết nối mạng' : skill.desc}</Text>
      </Pressable>
    );
  };

  return (
    <AppShell>
      <TopHeader mode="subpage" title="Luyện tập" subtitle="Chọn kỹ năng hoặc chế độ ôn từ vựng" showBack={false} />

      {!isOnline ? (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>
            Không có kết nối mạng — Các tính năng trực tuyến đã được tạm khóa. Bạn vẫn có thể ôn Flashcard &amp; Quiz, Ngữ pháp JLPT và chơi game ngoại tuyến.
          </Text>
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>Từ vựng</Text>
      {isPhone ? (
        <View style={styles.vocabStack}>
          <View style={styles.vocabPairRow}>
            {VOCAB_SHORTCUTS.map((item) => {
              const IconComp = item.Icon;
              const disabledOffline = !isOnline && item.key !== 'flashcard-quiz';
              return (
                <Pressable
                  key={item.key}
                  disabled={disabledOffline}
                  style={({ pressed }) => [
                    styles.vocabShortcutCard,
                    disabledOffline && styles.offlineDisabledCard,
                    pressed && !disabledOffline && styles.cardPressed,
                  ]}
                  onPress={() => router.push(item.route)}
                >
                  <View style={[styles.smallIconCircle, { backgroundColor: item.iconBg }]}>
                    <IconComp size={18} color={item.iconColor} />
                  </View>
                  <Text style={styles.vocabShortcutTitle}>{item.title}</Text>
                  <Text style={styles.vocabShortcutDesc}>
                    {disabledOffline ? 'Cần kết nối mạng' : item.desc}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            style={({ pressed }) => [styles.gameBanner, pressed && styles.cardPressed]}
            onPress={() => router.push(GAME_HUB.route)}
          >
            <View style={styles.gameIconCircle}>
              <TrophyArenaIcon size={20} color={nihongoTheme.colors.warning} />
            </View>
            <View style={styles.bannerMeta}>
              <Text style={styles.vocabShortcutTitle}>{GAME_HUB.title}</Text>
              <Text style={styles.vocabShortcutDesc}>{GAME_HUB.desc}</Text>
            </View>
            <View style={styles.bannerRightGroup}>
              <View style={[styles.ksPill, styles.gameKsPill]}>
                <CoinKsIcon size={12} color={nihongoTheme.colors.highlightHover} />
                <Text style={[styles.ksPillText, styles.gameKsPillText]}>+Xu KS</Text>
              </View>
              <ChevronRightIcon size={16} color={nihongoTheme.colors.warningText} />
            </View>
          </Pressable>
        </View>
      ) : (
        <View style={styles.vocabDesktopRow}>
          {VOCAB_SHORTCUTS.map((item) => {
            const IconComp = item.Icon;
            const disabledOffline = !isOnline && item.key !== 'flashcard-quiz';
            return (
              <Pressable
                key={item.key}
                disabled={disabledOffline}
                style={({ pressed }) => [
                  styles.vocabDesktopCard,
                  disabledOffline && styles.offlineDisabledCard,
                  pressed && !disabledOffline && styles.cardPressed,
                ]}
                onPress={() => router.push(item.route)}
              >
                <View style={[styles.smallIconCircle, { backgroundColor: item.iconBg }]}>
                  <IconComp size={18} color={item.iconColor} />
                </View>
                <Text style={styles.vocabShortcutTitle}>{item.title}</Text>
                <Text style={styles.vocabShortcutDesc}>
                  {disabledOffline ? 'Cần kết nối mạng' : item.desc}
                </Text>
              </Pressable>
            );
          })}

          <Pressable
            style={({ pressed }) => [
              styles.vocabDesktopCard,
              styles.vocabGameCard,
              pressed && styles.cardPressed,
            ]}
            onPress={() => router.push(GAME_HUB.route)}
          >
            <View style={styles.cardTopRow}>
              <View style={[styles.smallIconCircle, styles.gameSmallIconCircle]}>
                <TrophyArenaIcon size={18} color={nihongoTheme.colors.warning} />
              </View>
              <View style={[styles.ksPill, styles.gameKsPill]}>
                <CoinKsIcon size={12} color={nihongoTheme.colors.highlightHover} />
                <Text style={[styles.ksPillText, styles.gameKsPillText]}>+Xu KS</Text>
              </View>
            </View>
            <Text style={styles.vocabShortcutTitle}>{GAME_HUB.title}</Text>
            <Text style={styles.vocabShortcutDesc}>{GAME_HUB.desc}</Text>
          </Pressable>
        </View>
      )}

      <Text style={styles.sectionTitle}>Kỹ năng</Text>
      {phoneLockNotice ? (
        <View style={styles.lockNoticeBox}>
          <LockClosedIcon size={16} color={nihongoTheme.colors.warningText} />
          <Text style={styles.lockNoticeText}>
            Luyện nói &amp; Phỏng vấn 3D cùng AI hiện chỉ hỗ trợ trên trình duyệt máy tính (Web PC).
          </Text>
        </View>
      ) : null}

      {isPhone ? (
        <>
          <View style={styles.grid}>
            {MOBILE_ACTIVE_SKILLS.map(renderSkillTile)}
          </View>

          <Pressable
            style={({ pressed }) => [styles.lockedSkillBanner, pressed && styles.cardPressed]}
            onPress={() => setPhoneLockNotice(true)}
          >
            <View style={[styles.iconCircle, styles.lockedIconCircle]}>
              <LockClosedIcon size={20} color={nihongoTheme.colors.textMuted} />
            </View>
            <View style={styles.bannerMeta}>
              <Text style={styles.lockedBannerTitle}>Nói · Phỏng vấn 3D AI</Text>
              <Text style={styles.vocabShortcutDesc}>Khóa trên điện thoại (mở trên Web PC)</Text>
            </View>
            <View style={styles.webOnlyPill}>
              <Text style={styles.webOnlyPillText}>Chỉ trên Web</Text>
            </View>
          </Pressable>
        </>
      ) : (
        <>
          <View style={styles.grid}>
            {CORE_SKILLS.map(renderSkillTile)}
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.grammarWideCard,
              pressed && styles.cardPressed,
            ]}
            onPress={() => router.push(GRAMMAR_SKILL.route)}
          >
            <View style={[styles.iconCircle, styles.bannerIconCircle, { backgroundColor: GRAMMAR_SKILL.iconBg }]}>
              <GrammarSkillIcon size={22} color={GRAMMAR_SKILL.iconColor} />
            </View>
            <View style={styles.bannerMeta}>
              <Text style={styles.skillTitle}>{GRAMMAR_SKILL.title}</Text>
              <Text style={styles.skillDesc}>{GRAMMAR_SKILL.desktopDesc}</Text>
            </View>
            <View style={styles.ctaPill}>
              <Text style={styles.ctaPillText}>Luyện ngay</Text>
              <ChevronRightIcon size={15} color="#FFFFFF" />
            </View>
          </Pressable>
        </>
      )}
    </AppShell>
  );
}

const styles = StyleSheet.create({
  offlineBanner: {
    backgroundColor: nihongoTheme.colors.warningBg,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.warningBorder,
    borderRadius: nihongoTheme.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  offlineBannerText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: nihongoTheme.colors.warningText,
    lineHeight: 18,
  },
  offlineDisabledCard: {
    opacity: 0.42,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
    marginBottom: 10,
    marginTop: 4,
  },
  cardPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  vocabStack: {
    gap: 10,
    marginBottom: 20,
  },
  vocabPairRow: {
    flexDirection: 'row',
    gap: 10,
  },
  vocabShortcutCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 14,
    gap: 6,
    ...nihongoTheme.shadow.card,
    ...nihongoTheme.motion.pressable,
  },
  vocabDesktopRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
    marginBottom: 22,
  },
  vocabDesktopCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    padding: 16,
    gap: 6,
    ...nihongoTheme.shadow.card,
    ...nihongoTheme.motion.pressable,
  },
  vocabGameCard: {
    borderColor: nihongoTheme.colors.warningBorder,
    backgroundColor: nihongoTheme.colors.warningBg,
  },
  smallIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: nihongoTheme.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  gameSmallIconCircle: {
    backgroundColor: nihongoTheme.colors.surfaceSolid,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.warningBorder,
  },
  vocabShortcutTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  vocabShortcutDesc: {
    fontSize: 12,
    color: nihongoTheme.colors.textSecondary,
    lineHeight: 16,
  },
  gameBanner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: nihongoTheme.colors.warningBg,
    borderRadius: nihongoTheme.radius.card,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.warningBorder,
    paddingHorizontal: 14,
    paddingVertical: 13,
    ...nihongoTheme.shadow.card,
    ...nihongoTheme.motion.pressable,
  },
  gameIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: nihongoTheme.colors.surfaceSolid,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.warningBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  bannerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ksPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: nihongoTheme.colors.warningBg,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.warningBorder,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  gameKsPill: {
    backgroundColor: nihongoTheme.colors.highlightSoft,
    borderColor: nihongoTheme.colors.highlightBorder,
  },
  ksPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: nihongoTheme.colors.warningText,
  },
  gameKsPillText: {
    color: nihongoTheme.colors.highlightHover,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  skillCard: {
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    gap: 6,
    ...nihongoTheme.shadow.card,
    ...nihongoTheme.motion.pressable,
  },
  skillCardPhone: {
    width: '48.4%',
    padding: 14,
  },
  skillCardDesktop: {
    width: '48.6%',
    padding: 18,
  },
  iconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: nihongoTheme.colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  bannerIconCircle: {
    marginBottom: 0,
  },
  lockedIconCircle: {
    marginBottom: 0,
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
  },
  skillTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  skillDesc: {
    fontSize: 13,
    color: nihongoTheme.colors.textSecondary,
    lineHeight: 18,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  lockedSkillBanner: {
    width: '100%',
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: nihongoTheme.colors.surfaceSubtle,
    borderRadius: nihongoTheme.radius.card,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    paddingHorizontal: 14,
    paddingVertical: 13,
    opacity: 0.78,
    ...nihongoTheme.shadow.card,
    ...nihongoTheme.motion.pressable,
  },
  lockedBannerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: nihongoTheme.colors.textPrimary,
  },
  webOnlyPill: {
    backgroundColor: nihongoTheme.colors.chipNeutralBg,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  webOnlyPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: nihongoTheme.colors.textSecondary,
  },
  grammarWideCard: {
    width: '100%',
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: nihongoTheme.colors.surface,
    borderRadius: nihongoTheme.radius.card,
    borderWidth: 1,
    borderColor: nihongoTheme.colors.borderWarm,
    paddingHorizontal: 18,
    paddingVertical: 16,
    ...nihongoTheme.shadow.card,
    ...nihongoTheme.motion.pressable,
  },
  ctaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: nihongoTheme.colors.highlight,
    borderRadius: nihongoTheme.radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  ctaPillText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  lockNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: nihongoTheme.colors.warningBg,
    borderRadius: nihongoTheme.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  lockNoticeText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: nihongoTheme.colors.warningText,
    lineHeight: 18,
  },
});
