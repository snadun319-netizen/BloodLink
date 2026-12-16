import React, { useRef, useState } from 'react';
import { AuthError, AuthLayout } from '../components/auth/AuthLayout';
import { AppButton, AppTextInput } from '../components/ui';
import { useLanguage } from '../i18n';
import { requestPasswordReset } from '../services/authService';
import { isValidEmail } from '../utils/authValidation';

interface ResetPasswordStep1ScreenProps {
  onBack: () => void;
  onSendResetLink: (email: string) => void;
  onSignIn: () => void;
}

export function ResetPasswordStep1Screen({
  onBack,
  onSendResetLink,
  onSignIn,
}: ResetPasswordStep1ScreenProps) {
  const { t, td } = useLanguage();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const pending = useRef(false);

  async function submit() {
    if (pending.current) return;
    if (!isValidEmail(email)) {
      setEmailError(t('login.errorInvalidEmail'));
      return;
    }
    pending.current = true;
    setLoading(true);
    setError(undefined);
    setEmailError(undefined);
    const cleanEmail = email.trim().toLowerCase();
    try {
      await requestPasswordReset(cleanEmail);
      onSendResetLink(cleanEmail);
    } catch (err: any) {
      setError(err.message ? td(err.message) : t('reset.step1.errorSendFailed'));
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title={t('reset.step1.title')}
      description={t('reset.step1.description')}
      onBack={loading ? undefined : onBack}
      step={1}
      totalSteps={3}
    >
      <AppTextInput
        label={t('login.emailLabel')}
        placeholder={t('login.emailPlaceholder')}
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          setEmailError(undefined);
        }}
        keyboardType="email-address"
        autoComplete="email"
        autoCapitalize="none"
        error={emailError}
        disabled={loading}
        onSubmitEditing={submit}
        returnKeyType="send"
      />
      <AuthError message={error} />
      <AppButton label={t('reset.step1.sendCodeBtn')} loading={loading} onPress={submit} />
      <AppButton
        label={t('reset.backToSignIn')}
        variant="text"
        disabled={loading}
        onPress={onSignIn}
      />
    </AuthLayout>
  );
}
