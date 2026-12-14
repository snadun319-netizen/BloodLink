import React, { useState } from 'react';
import { ActivityIndicator, Pressable, PressableProps, StyleSheet, Text, View } from 'react-native';
import { borders, dimensions, radii, spacing, typography, uiColors as c } from '../../theme/tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'outlined' | 'text' | 'destructive';
export interface AppButtonProps extends Omit<PressableProps, 'children'> {
  label: string;
  variant?: ButtonVariant;
  loading?: boolean;
  icon?: React.ReactNode | ((color: string) => React.ReactNode);
}
const variants = {
  primary: { backgroundColor: c.burgundy, borderColor: c.burgundy, color: c.surface },
  secondary: { backgroundColor: c.soft, borderColor: c.soft, color: c.burgundy },
  outlined: { backgroundColor: c.surface, borderColor: c.border, color: c.burgundy },
  text: { backgroundColor: c.transparent, borderColor: c.transparent, color: c.burgundy },
  destructive: { backgroundColor: c.crimson, borderColor: c.crimson, color: c.surface },
};

export function AppButton({ label, variant = 'primary', loading = false, disabled, icon, style,
  onFocus, onBlur, onPress, accessibilityState, accessibilityLabel, ...rest }: AppButtonProps) {
  const [focused, setFocused] = useState(false);
  const blocked = !!disabled || loading || !!accessibilityState?.disabled || !!accessibilityState?.busy;
  const v = variants[variant];
  return <Pressable {...rest} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
    aria-busy={loading || !!accessibilityState?.busy} aria-disabled={blocked}
    accessibilityState={{ ...accessibilityState, disabled: blocked, busy: loading || !!accessibilityState?.busy }}
    disabled={blocked} onPress={blocked ? undefined : onPress}
    onFocus={event => { setFocused(true); onFocus?.(event); }} onBlur={event => { setFocused(false); onBlur?.(event); }}
    style={state => [s.button, { backgroundColor: v.backgroundColor, borderColor: v.borderColor },
      state.pressed && !blocked && { backgroundColor: variant === 'primary' ? c.pressed : variant === 'destructive' ? c.destructivePressed : c.soft },
      typeof style === 'function' ? style(state) : style, focused && s.focused, blocked && s.disabled]}>
    {loading ? <ActivityIndicator color={v.color} accessible={false} /> : icon ? <View accessible={false}>{typeof icon === 'function' ? icon(v.color) : icon}</View> : null}
    <Text style={[s.label, { color: v.color }]}>{label}</Text>
  </Pressable>;
}
const s = StyleSheet.create({
  button: { minHeight: dimensions.control, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    borderRadius: radii.control, borderWidth: borders.regular, flexDirection: 'row', gap: spacing.sm, alignItems: 'center', justifyContent: 'center' },
  label: { ...typography.label, flexShrink: 1, textAlign: 'center' },
  focused: { outlineStyle: 'solid', outlineWidth: borders.focus, outlineColor: c.crimson, outlineOffset: borders.focus },
  disabled: { opacity: 0.55 },
});
