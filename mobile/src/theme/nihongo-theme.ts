import { Platform, type ViewStyle } from 'react-native';

export const nihongoTheme = {
  colors: {
    // 60% — Frosted Surfaces over Pre-Blurred Scenic Kyoto Backdrop
    bgBase: '#F7FAF7',
    bgWarm: '#F1F7F3',
    bgPeach: '#E5F1E9',
    surface: 'rgba(255, 255, 255, 0.88)',
    surfaceSolid: '#FFFFFF',
    surfaceSubtle: 'rgba(244, 250, 246, 0.84)',
    surfaceMuted: 'rgba(233, 243, 238, 0.86)',
    surfaceAccent: 'rgba(235, 248, 240, 0.88)',
    sidebarGlass: 'rgba(246, 252, 249, 0.86)',

    // 10% — Refined Leaf / Matcha Green Primary (4.68:1 WCAG AA contrast with white)
    accent: '#188547',
    accentHover: '#136B39',
    accentDeep: '#10532D',
    accentSoft: '#EAF7EF',
    accentPill: '#D7F0E0',
    accentBorder: '#9FD6B5',
    accentDisabled: '#A7DCBC',
    accentTint: 'rgba(24, 133, 71, 0.14)',

    // Torii Vermilion — Standout Kyoto Accent Paired with Matcha Green
    highlight: '#D4453B',
    highlightHover: '#B5332A',
    highlightSoft: 'rgba(255, 241, 238, 0.90)',
    highlightBorder: '#F2B9B2',

    // 30% — Pine-Ink Typography & Frosted Sage Borders
    textPrimary: '#15291E',
    textSecondary: '#476152',
    textMuted: '#6F8778',
    borderWarm: 'rgba(186, 214, 198, 0.78)',
    borderLight: 'rgba(210, 230, 219, 0.72)',
    borderStrong: '#B7D3C1',
    chipNeutralBg: '#ECF3EE',
    trackNeutral: '#DCE8DF',
    backdrop: 'rgba(16, 32, 23, 0.45)',

    // Semantic — Harmonized with Matcha Green
    success: '#15803D',
    successBg: '#E7F6EC',
    successBorder: '#9BD8B2',
    successText: '#146C38',

    // Warm Yuzu-Honey Gold (vivid companion to Matcha Green & Kyoto Torii)
    warning: '#C97B12',
    warningBg: 'rgba(254, 247, 224, 0.90)',
    warningBorder: '#ECC978',
    warningText: '#8E5306',

    // Refined Cinnabar-Crimson
    danger: '#C83E3B',
    dangerBg: '#FDF1F0',
    dangerBorder: '#F2BFBD',
    dangerText: '#A62D2A',

    // Calm Ocean-Teal (analogous to green)
    info: '#0E7490',
    infoBg: '#EBF6F8',
    infoBorder: '#AEDCE4',
    infoText: '#0E5F76',

    // Companion accents (Games, Grammar Blitz, JLPT N2, Sushi)
    teal: '#0F766E',
    tealBg: '#EAF7F5',
    tealBorder: '#9DDAD2',
    tealText: '#0D5E58',

    indigo: '#4E5D94',
    indigoBg: '#EFF2FA',
    indigoBorder: '#C5CEE8',
    indigoText: '#3D4B7D',
  },
  radius: {
    card: 22,
    md: 16,
    button: 14,
    pill: 9999,
  },
  layout: {
    maxWidth: 1180,
    dockBottomOffset: 16,
    contentBottomPadding: 112,
  },
  shadow: {
    card: Platform.select<ViewStyle>({
      web: { boxShadow: '0 4px 20px rgba(17, 56, 38, 0.08)' } as ViewStyle,
      default: {
        shadowColor: '#136B39',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.07,
        shadowRadius: 14,
        elevation: 3,
      },
    }) as ViewStyle,
    dock: Platform.select<ViewStyle>({
      web: { boxShadow: '0 8px 30px rgba(21, 41, 30, 0.10)' } as ViewStyle,
      default: {
        shadowColor: '#15291E',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 18,
        elevation: 8,
      },
    }) as ViewStyle,
  },
  motion: {
    pressable: Platform.select<ViewStyle>({
      web: {
        transitionProperty: 'transform, opacity, background-color, border-color, box-shadow',
        transitionDuration: '160ms',
        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
        cursor: 'pointer',
      } as unknown as ViewStyle,
      default: {},
    }) as ViewStyle,
  },
} as const;
