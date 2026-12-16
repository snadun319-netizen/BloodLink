import React, { useRef, useState } from 'react';
import { AuthError, AuthLayout } from '../components/auth/AuthLayout';
import { PasswordRequirements } from '../components/auth/PasswordRequirements';
import { AppButton, AppPasswordInput, AppStatusBadge } from '../components/ui';
import { useLanguage } from '../i18n';
import { resetPassword } from '../services/authService';
import { getPasswordError } from '../utils/password';

interface ResetPasswordStep3ScreenProps {
  onBack: () => void;
  onResetComplete: () => void;
  onSignIn: () => void;
  email?: string;
  resetToken?: string;
}

export function ResetPasswordStep3Screen({
  onBack,
  onResetComplete,
  onSignIn,
  email = '',
  resetToken,
}: ResetPasswordStep3ScreenProps) {
  const { language, t, td } = useLanguage();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);
  const pending = useRef(false);

  async function submit() {
    if (pending.current || complete) return;
    setAttempted(true);
    setError(undefined);
    if (getPasswordError(password, language) || password !== confirmation) return;
    if (!resetToken || !email) {
      setError(t('reset.step3.errorVerifyFirst'));
      return;
    }
    pending.current = true;
    setLoading(true);
    try {
      await resetPassword(email, password, confirmation, resetToken);
      setComplete(true);
      setPassword('');
      setConfirmation('');
    } catch (err: any) {
      setError(err.message ? td(err.message) : t('reset.step3.errorResetFailed'));
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  if (complete) {
    return (
      <AuthLayout
        title={t('reset.step3.completeTitle')}
        description={t('reset.step3.completeDescription')}
      >
        <AppStatusBadge label={t('reset.step3.completeBadge')} tone="success" />
        <AppButton label={t('reset.backToSignIn')} onPress={onResetComplete} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={t('reset.step3.title')}
      description={t('reset.step3.description')}
      onBack={loading ? undefined : onBack}
      step={3}
      totalSteps={3}
    >
      <AppPasswordInput
        label={t('reset.step3.newPasswordLabel')}
        placeholder={t('reset.step3.newPasswordPlaceholder')}
        purpose="new"
        value={password}
        onChangeText={setPassword}
        disabled={loading}
        error={attempted ? getPasswordError(password, language) : undefined}
      />
      <PasswordRequirements password={password} />
      <AppPasswordInput
        label={t('reset.step3.confirmNewPasswordLabel')}
        placeholder={t('reset.step3.confirmNewPasswordPlaceholder')}
        purpose="new"
        value={confirmation}
        onChangeText={setConfirmation}
        disabled={loading}
        error={
          attempted && password !== confirmation ? t('register.step4.passwordsMismatch') : undefined
        }
        success={
          !!confirmation && password === confirmation
            ? t('register.step4.passwordsMatch')
            : false
        }
        onSubmitEditing={submit}
      />
      <AuthError message={error} />
      <AppButton label={t('reset.step3.resetPasswordBtn')} loading={loading} onPress={submit} />
      <AppButton
        label={t('reset.backToSignIn')}
        variant="text"
        onPress={onSignIn}
        disabled={loading}
      />
    </AuthLayout>
  );
}
