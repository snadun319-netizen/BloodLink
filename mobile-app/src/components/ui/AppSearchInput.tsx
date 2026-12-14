import { Ionicons } from '@expo/vector-icons';
import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';
import { dimensions, uiColors } from '../../theme/tokens';
import { AppTextInput, AppTextInputProps } from './AppTextInput';

export interface AppSearchInputProps extends Omit<AppTextInputProps, 'value' | 'defaultValue' | 'leadingIcon' | 'trailingIcon' | 'secureTextEntry' | 'multiline'> {
  value: string;
  onChangeText: (value: string) => void;
  onClear?: () => void;
}
export const AppSearchInput = forwardRef<TextInput, AppSearchInputProps>(function AppSearchInput({ onClear, ...props }, ref) {
  const input = useRef<TextInput>(null);
  useImperativeHandle(ref, () => input.current!);
  const blocked = props.disabled || props.loading || props.editable === false || props.readOnly || props.accessibilityState?.disabled;
  return <AppTextInput autoCapitalize="none" autoCorrect={false} returnKeyType="search" {...props} ref={input}
    leadingIcon={<Ionicons name="search-outline" size={dimensions.icon} color={uiColors.textSecondary} />}
    trailingIcon={props.value ? <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${props.label.toLowerCase()}`}
      aria-disabled={!!blocked}
      disabled={blocked} accessibilityState={{ disabled: !!blocked }} style={s.clear} onPress={() => { props.onChangeText(''); onClear?.(); input.current?.focus(); }}>
      <Ionicons name="close-circle-outline" size={dimensions.icon} color={uiColors.textSecondary} />
    </Pressable> : undefined} />;
});
const s = StyleSheet.create({ clear: { minWidth: dimensions.touch, minHeight: dimensions.touch, alignItems: 'center', justifyContent: 'center' } });
