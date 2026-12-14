import React, { useEffect, useRef, useState } from 'react';
import { Text, TextInput } from 'react-native';
import { AuthError, AuthLayout, authStyles as s } from '../components/auth/AuthLayout';
import { OtpInput } from '../components/auth/OtpInput';
import { AppButton } from '../components/ui';
import { verifyPasswordResetOtp, requestPasswordReset } from '../services/authService';
import { maskRegistrationEmail } from '../utils/registration';
interface ResetPasswordStep2ScreenProps { onBack: () => void; onVerify: (otp: string, resetToken?: string) => void; onChangeEmail: () => void; email?: string; }
export function ResetPasswordStep2Screen({ onBack, onVerify, onChangeEmail, email = '' }: ResetPasswordStep2ScreenProps) {
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(__DEV__ ? 0 : 45);
  const [operation, setOperation] = useState<'verify' | 'resend'>();
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState('Check your inbox or spam folder.');
  const pending = useRef(false), inputRef = useRef<TextInput>(null);
  const busy = operation !== undefined;
  useEffect(() => {
    const timer = setInterval(() => setCooldown(value => Math.max(0, value - 1)), 1000);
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
      setMessage('A new code has been requested. Check your email.');
    }
    catch (err: any) { setError(err.message || 'Could not resend your code. Try again.'); }
    finally {
      pending.current = false;
      setOperation(undefined);
    }
  }
  async function verify() {
    if (pending.current) return;
    if (!email) {
      setError('Go back and enter your registered email.');
      return;
    }
    if (code.length !== 6) {
      setError('Enter all six digits from your email.');
      inputRef.current?.focus();
      return;
    }
    pending.current = true;
    setOperation('verify');
    setError(undefined);
    try {
      const result = await verifyPasswordResetOtp(email, code);
      if (!result.resetToken) {
        setError('Verification could not be completed. Request a new code.');
        return;
      }
      onVerify(code, result.resetToken);
    } catch (err: any) { setError(err.message || 'This code is invalid or expired. Check it or request a new code.'); }
    finally {
      pending.current = false;
      setOperation(undefined);
    }
  }
  return <AuthLayout
    title="Check your email"
    description={`Enter the six-digit code sent to ${maskRegistrationEmail(email)}.`}
    onBack={busy ? undefined : onBack}
    step={2}
    totalSteps={3}>
    <OtpInput
      ref={inputRef}
      value={code}
      onChangeText={value => {
        setCode(value);
        setError(undefined);
      }}
      disabled={busy}
      onSubmit={verify} />
    <Text accessibilityLiveRegion="polite" style={s.text}>{operation === 'resend' ? 'Requesting a new code…' : message}</Text>
    <AuthError message={error} />
    <AppButton
      label="Verify code"
      loading={operation === 'verify'}
      disabled={operation === 'resend'}
      onPress={verify} />
    <AppButton
      label={cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
      variant="text"
      loading={operation === 'resend'}
      disabled={busy || cooldown > 0 || !email}
      onPress={resend} />
    <AppButton
      label="Use a different email"
      variant="text"
      disabled={busy}
      onPress={onChangeEmail} />
  </AuthLayout>;
}
