import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuthFooterLink, AuthLayout, authStyles as s } from '../components/auth/AuthLayout';
import { AppButton } from '../components/ui';
import { useLanguage } from '../i18n';
import { BLOOD_GROUPS, isSupportedBloodGroup } from '../utils/authValidation';
import { spacing, typography, uiColors as c } from '../theme/tokens';
interface CreateAccountStep2ScreenProps { onBack: () => void; onContinue: (group: string) => void; onSignIn: () => void; initialBloodGroup?: string; }
export function CreateAccountStep2Screen({ onBack, onContinue, onSignIn, initialBloodGroup }: CreateAccountStep2ScreenProps) {
  const { t } = useLanguage();
  const [selected, setSelected] = useState(isSupportedBloodGroup(initialBloodGroup) ? initialBloodGroup : '');
  return <AuthLayout
    title={t('register.step2.title')}
    description={t('register.step2.description')}
    onBack={onBack}
    step={2}>
    <View style={styles.grid}>{BLOOD_GROUPS.map(group => <AppButton
      key={group}
      label={group}
      accessibilityLabel={t('register.step2.bloodGroupA11y', { group })}
      aria-pressed={selected === group}
      accessibilityState={{ selected: selected === group }}
      variant={selected === group ? 'primary' : 'outlined'}
      onPress={() => setSelected(group)}
      style={styles.group}
      icon={color => <Ionicons name={selected === group ? 'checkmark-circle' : 'water-outline'} size={20} color={color} />} />)}</View>
    <Text accessibilityLiveRegion="polite" style={s.text}>{selected ? t('register.step2.selectedStatus', { group: selected }) : t('register.step2.unselectedStatus')}</Text>
    <Text style={styles.note}>{t('register.step2.note')}</Text>
    <AppButton label={t('common.continue')} disabled={!isSupportedBloodGroup(selected)} onPress={() => { if (isSupportedBloodGroup(selected)) onContinue(selected); }} />
    <AuthFooterLink prompt={t('register.alreadyRegistered')} actionLabel={t('common.signIn')} onPress={onSignIn} />
  </AuthLayout>;
}
const styles = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }, group: { width: '47%', flexGrow: 1, minHeight: 72 }, note: { ...typography.caption, color: c.textSecondary } });
