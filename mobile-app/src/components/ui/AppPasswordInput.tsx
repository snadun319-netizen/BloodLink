import { Ionicons } from '@expo/vector-icons';
import React, { forwardRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';
import { dimensions, uiColors } from '../../theme/tokens';
import { AppTextInput, AppTextInputProps } from './AppTextInput';

export interface AppPasswordInputProps extends Omit<AppTextInputProps, 'secureTextEntry' | 'trailingIcon' | 'multiline'> {
  purpose?: 'current' | 'new';
}
export const AppPasswordInput = forwardRef<TextInput, AppPasswordInputProps>(function AppPasswordInput({
  purpose = 'current', label, disabled, loading, editable, ...props
}, ref) {
  const [visible, setVisible] = useState(false);
  const blocked = disabled || loading || editable === false || props.readOnly || props.accessibilityState?.disabled;
  return <AppTextInput autoCapitalize="none" autoCorrect={false}
    autoComplete={purpose === 'new' ? 'new-password' : 'current-password'} textContentType={purpose === 'new' ? 'newPassword' : 'password'}
    {...props} ref={ref} label={label} disabled={disabled} loading={loading} editable={editable} secureTextEntry={!visible}
    trailingIcon={<Pressable disabled={blocked} accessibilityRole="button" accessibilityLabel={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
      aria-disabled={!!blocked}
      accessibilityState={{ disabled: !!blocked }} onPress={() => setVisible(current => !current)} style={s.toggle}>
      <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={dimensions.icon} color={uiColors.textSecondary} />
    </Pressable>} />;
});
const s = StyleSheet.create({ toggle: { minWidth: dimensions.touch, minHeight: dimensions.touch, alignItems: 'center', justifyContent: 'center' } });
