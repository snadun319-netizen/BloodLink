import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuthLayout, authStyles as s } from '../components/auth/AuthLayout';
import { AppButton, AppStatusBadge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n';
import { isSupportedBloodGroup } from '../utils/authValidation';
import { uiColors as c } from '../theme/tokens';

interface RegisteredSuccessScreenProps {
  onGoToDashboard: () => void;
  bloodGroup?: string;
  isNewAccount?: boolean;
}

export function RegisteredSuccessScreen({
  onGoToDashboard,
  bloodGroup,
  isNewAccount = true,
}: RegisteredSuccessScreenProps) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const group = user?.bloodGroup || bloodGroup;
  const status = user?.verificationStatus;
  const statusLabel =
    status === 'approved'
      ? t('register.success.statusVerified')
      : status === 'pending'
        ? t('register.success.statusPending')
        : status === 'rejected'
          ? t('register.success.statusRejected')
          : t('register.success.statusNotVerified');

  return (
    <AuthLayout
      title={isNewAccount ? t('register.success.titleNew') : t('register.success.titleReturning')}
      description={
        user?.fullName
          ? t('register.success.welcomeNamed', { name: user.fullName })
          : t('register.success.welcomeGeneric')
      }
    >
      <Ionicons name="checkmark-circle-outline" size={48} color={c.success} />
      {isSupportedBloodGroup(group) && (
        <View style={s.row}>
          <Text style={s.label}>{t('register.success.bloodGroup')}</Text>
          <AppStatusBadge label={group} />
        </View>
      )}
      <View style={s.section}>
        <Text style={s.label}>{t('register.success.donorVerification')}</Text>
        <AppStatusBadge label={statusLabel} tone={status === 'approved' ? 'success' : 'neutral'} />
        <Text style={s.text}>{t('register.success.profileHint')}</Text>
      </View>
      <AppButton label={t('register.success.goToDashboard')} onPress={onGoToDashboard} />
    </AuthLayout>
  );
}
