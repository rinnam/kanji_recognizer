import { Platform, type ViewStyle } from 'react-native';

export const nihongoTheme = {
  colors: {
    bgBase: '#F8FBF8',
    bgWarm: '#F1F8F3',
    bgPeach: '#E2F3E7',
    surface: '#FFFFFF',
    surfaceSubtle: '#F4FAF5',
    accent: '#16A34A',
    accentHover: '#15803D',
    accentSoft: '#ECFDF3',
    accentPill: '#DCFCE7',
    accentDisabled: '#BBF7D0',
    textPrimary: '#14261C',
    textSecondary: '#4B6354',
    textMuted: '#738A7B',
    borderWarm: '#DCECE1',
    borderLight: '#E8F2EB',
    successBg: '#E8F5E9',
    successText: '#1B873F',
    warningBg: '#FFF3E0',
    warningText: '#B45309',
    chipNeutralBg: '#EFF4F0',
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
      web: { boxShadow: '0 4px 20px rgba(21, 128, 61, 0.07)' } as ViewStyle,
      default: {
        shadowColor: '#15803D',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 14,
        elevation: 3,
      },
    }) as ViewStyle,
    dock: Platform.select<ViewStyle>({
      web: { boxShadow: '0 8px 30px rgba(30, 30, 30, 0.10)' } as ViewStyle,
      default: {
        shadowColor: '#1E1E1E',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 18,
        elevation: 8,
      },
    }) as ViewStyle,
  },
} as const;
