import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Circle, Path, Ellipse, Polygon } from 'react-native-svg';
import { nihongoTheme } from '../theme/nihongo-theme';

interface ShibaAvatarProps {
  size?: number;
  badgeColor?: string;
}

export function ShibaAvatar({ size = 40, badgeColor = nihongoTheme.colors.accentSoft }: ShibaAvatarProps) {
  return (
    <View style={[styles.wrap, { width: size, height: size, borderRadius: size / 2, backgroundColor: badgeColor }]}>
      <Svg width={size * 0.84} height={size * 0.84} viewBox="0 0 64 64">
        {/* Hai tai nhọn đặc trưng của Shiba Inu */}
        <Polygon points="12,28 15,9 28,20" fill="#D97828" />
        <Polygon points="52,28 49,9 36,20" fill="#D97828" />
        <Polygon points="15,25 17,13 25,21" fill="#FFE6CC" />
        <Polygon points="49,25 47,13 39,21" fill="#FFE6CC" />

        {/* Đầu Shiba màu vàng cam */}
        <Ellipse cx="32" cy="36" rx="22" ry="19" fill="#EE8D3A" />

        {/* Phần má & mõm trắng kem (Urajiro) */}
        <Path
          d="M11 39 C11 32, 20 31, 26 35 C29 37, 30 33, 32 33 C34 33, 35 37, 38 35 C44 31, 53 32, 53 39 C53 49, 43 55, 32 55 C21 55, 11 49, 11 39 Z"
          fill="#FFF8F0"
        />

        {/* Lông mày trắng nhỏ đặc trưng (Shiba maro) */}
        <Ellipse cx="24" cy="25.5" rx="2.6" ry="1.6" fill="#FFF3E4" />
        <Ellipse cx="40" cy="25.5" rx="2.6" ry="1.6" fill="#FFF3E4" />

        {/* Mắt tròn sáng */}
        <Circle cx="23.5" cy="31.5" r="2.9" fill="#1F1916" />
        <Circle cx="40.5" cy="31.5" r="2.9" fill="#1F1916" />
        <Circle cx="24.5" cy="30.4" r="1" fill="#FFFFFF" />
        <Circle cx="41.5" cy="30.4" r="1" fill="#FFFFFF" />

        {/* Má hồng */}
        <Ellipse cx="17.5" cy="39" rx="3.2" ry="2" fill="#FFB3A1" opacity={0.7} />
        <Ellipse cx="46.5" cy="39" rx="3.2" ry="2" fill="#FFB3A1" opacity={0.7} />

        {/* Mũi & miệng cười */}
        <Ellipse cx="32" cy="36.5" rx="3.2" ry="2.2" fill="#2A1E17" />
        <Path
          d="M27.5 40.5 Q30 43.5 32 40.5 Q34 43.5 36.5 40.5"
          stroke="#2A1E17"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
