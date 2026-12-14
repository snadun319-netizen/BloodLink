import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { radii, spacing, StatusTone, statusColors, typography } from '../../theme/tokens';

export interface AppStatusBadgeProps { label: string; tone?: StatusTone; icon?: React.ReactNode; style?: StyleProp<ViewStyle> }
export function AppStatusBadge({ label, tone = 'neutral', icon, style }: AppStatusBadgeProps) {
  const palette = statusColors[tone];
  return <View accessible accessibilityLabel={label} style={[s.badge, { backgroundColor: palette.background }, style]}>
    {icon && <View accessible={false}>{icon}</View>}<Text style={[s.label, { color: palette.foreground }]}>{label}</Text>
  </View>;
}
const s = StyleSheet.create({
  badge: { alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radii.small },
  label: { ...typography.caption, fontWeight: '600', flexShrink: 1 },
});
