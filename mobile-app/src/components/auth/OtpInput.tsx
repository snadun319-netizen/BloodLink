import React, { forwardRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useLanguage } from '../../i18n';
import { borders, dimensions, radii, spacing, typography, uiColors as c } from '../../theme/tokens';

/** One real input preserves paste, autofill, backspace and screen-reader order. */
export const OtpInput = forwardRef<React.ComponentRef<typeof TextInput>, { value: string; onChangeText: (value: string) => void; disabled?: boolean; onSubmit?: () => void }>(
  function OtpInput({ value, onChangeText, disabled, onSubmit }, ref) {
    const [focused, setFocused] = useState(false);
    const { t } = useLanguage();
    return <View style={{ gap: spacing.sm }}>
      <Text style={{ ...typography.label, color: c.text }}>{t('otp.label')}</Text>
      <View style={[s.frame, focused && { borderColor: c.burgundy }, disabled && { opacity: 0.55 }]}>
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
          style={s.cells}>
          {Array.from({ length: 6 }, (_, index) => <View key={index} style={[s.cell, focused && index === Math.min(value.length, 5) && { backgroundColor: c.soft }]}>
            <Text style={s.digit}>{value[index] || '·'}</Text>
          </View>)}
        </View>
        <TextInput
          ref={ref}
          value={value}
          onChangeText={text => onChangeText(text.replace(/\D/g, '').slice(0, 6))}

          accessibilityLabel={t('otp.a11yLabel')}
          accessibilityHint={t('otp.a11yHint')}

          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          keyboardType="number-pad"
          inputMode="numeric"

          editable={!disabled}
          caretHidden
          selectionColor={c.transparent}
          style={s.input}

          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={onSubmit}
          returnKeyType="done" />
      </View>
    </View>;
  });
const s = StyleSheet.create({
  frame: { borderWidth: borders.focus, borderColor: c.border, borderRadius: radii.control, overflow: 'hidden' },
  cells: { flexDirection: 'row', gap: spacing.xs, padding: spacing.xs },
  cell: { flex: 1, minHeight: dimensions.control, alignItems: 'center', justifyContent: 'center', borderRadius: radii.small, backgroundColor: c.background },
  digit: { ...typography.section, color: c.text },
  input: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0.01, fontSize: 16 },
});
