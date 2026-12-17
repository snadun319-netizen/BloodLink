import React, { useEffect, useRef, useState } from 'react';
import { Text, TextInput } from 'react-native';
import { AuthError, AuthLayout, authStyles as s } from '../components/auth/AuthLayout';
import { OtpInput } from '../components/auth/OtpInput';
import { AppButton } from '../components/ui';
import { useLanguage } from '../i18n';
import { verifyPasswordResetOtp, requestPasswordReset } from '../services/authService';
import { maskRegistrationEmail } from '../utils/registration';

interface ResetPasswordStep2ScreenProps {
  onBack: () => void;
  onVerify: (otp: string, resetToken?: string) => void;
  onChangeEmail: () => void;
  email?: string;
}

export function ResetPasswordStep2Screen({
  onBack,
  onVerify,
  onChangeEmail,
  email = '',
}: ResetPasswordStep2ScreenProps) {
  const { language, t, td } = useLanguage();
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(__DEV__ ? 0 : 45);
  const [operation, setOperation] = useState<'verify' | 'resend'>();
  const [error, setError] = useState<string>();
  const [resent, setResent] = useState(false);
  const pending = useRef(false);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const busy = operation !== undefined;

  useEffect(() => {
    const timer = setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, []);

  async function resend() {
    if (pending.current || cooldown > 0 || !email) return;
    pending.current = true;
    setOperation('resend');
    setError(undefined);
    try {
      await requestPasswordReset(email);
      setCooldown(__DEV__ ? 0 : 45);
      setCode('');
      setResent(true);
    } catch (err: any) {
      setError(err.message ? td(err.message) : t('reset.step2.errorResendFailed'));
    } finally {
      pending.current = false;
      setOperation(undefined);
    }
  }

  async function verify() {
    if (pending.current) return;
    if (!email) {
      setError(t('reset.step2.errorMissingEmail'));
      return;
    }
    if (code.length !== 6) {
      setError(t('reset.step2.errorEnter6Digits'));
      inputRef.current?.focus();
      return;
    }
    pending.current = true;
    setOperation('verify');
    setError(undefined);
    try {
      const result = await verifyPasswordResetOtp(email, code);
      if (!result.resetToken) {
        setError(t('reset.step2.errorIncomplete'));
        return;
      }
      onVerify(code, result.resetToken);
    } catch (err: any) {
      setError(err.message ? td(err.message) : t('reset.step2.errorInvalidOrExpired'));
    } finally {
      pending.current = false;
      setOperation(undefined);
    }
  }

  const statusText =
    operation === 'resend'
      ? t('reset.step2.requestingNew')
      : resent
        ? t('reset.step2.newCodeRequested')
        : t('register.step3.checkInbox');

  return (
    <AuthLayout
      title={t('reset.step2.title')}
      description={t('reset.step2.description', { email: maskRegistrationEmail(email, language) })}
      onBack={busy ? undefined : onBack}
      step={2}
      totalSteps={3}
    >
      <OtpInput
        ref={inputRef}
        value={code}
        onChangeText={(value) => {
          setCode(value);
          setError(undefined);
        }}
        disabled={busy}
        onSubmit={verify}
      />
      <Text accessibilityLiveRegion="polite" style={s.text}>
        {statusText}
      </Text>
      <AuthError message={error} />
      <AppButton
        label={t('reset.step2.verifyCodeBtn')}
        loading={operation === 'verify'}
        disabled={operation === 'resend'}
        onPress={verify}
      />
      <AppButton
        label={
          cooldown > 0
            ? t('register.step3.resendIn', { seconds: cooldown })
            : t('register.step3.resendCode')
        }
        variant="text"
        loading={operation === 'resend'}
        disabled={busy || cooldown > 0 || !email}
        onPress={resend}
      />
      <AppButton
        label={t('reset.step2.useDifferentEmail')}
        variant="text"
        disabled={busy}
        onPress={onChangeEmail}
      />
    </AuthLayout>
  );
}
