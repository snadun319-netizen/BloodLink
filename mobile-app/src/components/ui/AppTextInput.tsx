import React, { forwardRef, useId, useState } from 'react';
import { ActivityIndicator, Platform, StyleProp, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { borders, dimensions, radii, spacing, typography, uiColors as c } from '../../theme/tokens';

export interface AppTextInputProps extends TextInputProps {
  label: string;
  helperText?: string;
  error?: string;
  success?: boolean | string;
  disabled?: boolean;
  loading?: boolean;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

export const AppTextInput = forwardRef<React.ComponentRef<typeof TextInput>, AppTextInputProps>(function AppTextInput({
  label, helperText, error, success, disabled = false, loading = false, leadingIcon, trailingIcon,
  containerStyle, style, editable = true, multiline, onFocus, onBlur, accessibilityLabel, accessibilityHint, nativeID, ...rest
}, ref) {
  const generatedId = useId();
  const id = nativeID ?? `field-${generatedId}`;
  const [focused, setFocused] = useState(false);
  const blocked = disabled || !editable || loading || !!rest.readOnly || !!rest.accessibilityState?.disabled;
  const message = error || (typeof success === 'string' ? success : helperText);
  const messageId = `${id}-message`;
  const webAccessibility = Platform.OS === 'web' ? { 'aria-invalid': !!error, 'aria-busy': loading,
    'aria-disabled': blocked, 'aria-describedby': message ? messageId : undefined } : {};
  return <View style={[s.container, containerStyle]}>
    <Text nativeID={`${id}-label`} style={s.label}>{label}</Text>
    <View style={[s.frame, focused && !blocked && s.focused, !!success && s.success, !!error && s.error, blocked && s.disabled]}>
      {leadingIcon && <View style={s.adornment} accessible={false}>{leadingIcon}</View>}
      <TextInput {...rest} {...webAccessibility} ref={ref} nativeID={id} editable={!blocked} multiline={multiline}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={[accessibilityHint, message].filter(Boolean).join('. ') || undefined}
        accessibilityState={{ ...rest.accessibilityState, disabled: blocked, busy: loading }}
        placeholderTextColor={rest.placeholderTextColor ?? c.textSecondary} selectionColor={rest.selectionColor ?? c.crimson}
        onFocus={event => { setFocused(true); onFocus?.(event); }} onBlur={event => { setFocused(false); onBlur?.(event); }}
        style={[s.input, Platform.OS === 'web' && s.webInput, multiline && s.multiline, style]} />
      {loading ? <ActivityIndicator color={c.burgundy} style={s.adornment} accessibilityLabel="Loading field" /> : trailingIcon ? <View style={s.adornment}>{trailingIcon}</View> : null}
    </View>
    {!!message && <Text nativeID={messageId} accessibilityRole={error ? 'alert' : undefined} accessibilityLiveRegion="polite"
      style={[s.message, !!success && s.successText, !!error && s.errorText]}>{message}</Text>}
  </View>;
});
const s = StyleSheet.create({
  container: { gap: spacing.sm, minWidth: 0 }, label: { ...typography.label, color: c.text },
  frame: { minHeight: dimensions.control, flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface,
    borderWidth: borders.regular, borderColor: c.border, borderRadius: radii.control, paddingHorizontal: spacing.md },
  input: { ...typography.body, color: c.text, flex: 1, minWidth: 0, paddingVertical: spacing.md, paddingHorizontal: 0 },
  webInput: { outlineWidth: 0, outlineColor: c.transparent },
  multiline: { minHeight: dimensions.multiline, textAlignVertical: 'top' },
  adornment: { marginHorizontal: spacing.xs },
  focused: { borderColor: c.burgundy, outlineStyle: 'solid', outlineColor: c.burgundy, outlineWidth: borders.focus, outlineOffset: borders.focus },
  success: { borderColor: c.success }, error: { borderColor: c.error }, disabled: { backgroundColor: c.background, opacity: 0.65 },
  message: { ...typography.caption, color: c.textSecondary }, successText: { color: c.success }, errorText: { color: c.error },
});
