import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../../i18n';
import { passwordRequirements } from '../../utils/password';
import { spacing, typography, uiColors as c } from '../../theme/tokens';

export function PasswordRequirements({ password }: { password: string }) {
  const { language, t } = useLanguage();
  return <View style={{ gap: spacing.sm }}>{passwordRequirements(password, language).map(item =>
    <View
      key={item.label}
      accessible
      accessibilityLabel={`${item.label}: ${item.met ? t('password.met') : t('password.notMet')}`}
      style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
      <Ionicons name={item.met ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={item.met ? c.success : c.textSecondary} />
      <Text style={{ ...typography.caption, color: item.met ? c.success : c.textSecondary, flex: 1 }}>{item.label}</Text>
    </View>)}</View>;
}
