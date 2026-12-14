import React, { useRef, useState } from 'react';
import { AuthError, AuthLayout } from '../components/auth/AuthLayout';
import { AppButton, AppTextInput } from '../components/ui';
import { requestPasswordReset } from '../services/authService';
import { isValidEmail } from '../utils/authValidation';
interface ResetPasswordStep1ScreenProps { onBack: () => void; onSendResetLink: (email: string) => void; onSignIn: () => void; }
export function ResetPasswordStep1Screen({ onBack, onSendResetLink, onSignIn }: ResetPasswordStep1ScreenProps) {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const pending = useRef(false);
  async function submit() {
    if (pending.current) return;
    if (!isValidEmail(email)) {
      setEmailError('Enter a valid email address.');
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
    }
    catch (err: any) { setError(err.message || 'Could not send a code. Check your connection and try again.'); }
    finally {
      pending.current = false;
      setLoading(false);
    }
  }
  return <AuthLayout
    title="Forgot your password?"
    description="Enter your registered email. If an account exists, we will send a six-digit verification code."
    onBack={loading ? undefined : onBack}
    step={1}
    totalSteps={3}>
    <AppTextInput
      label="Email address"
      placeholder="you@example.com"
      value={email}
      onChangeText={value => {
        setEmail(value);
        setEmailError(undefined);
      }}
      keyboardType="email-address"
      autoComplete="email"
      autoCapitalize="none"
      error={emailError}
      disabled={loading}
      onSubmitEditing={submit}
      returnKeyType="send" />
    <AuthError message={error} />
    <AppButton label="Send verification code" loading={loading} onPress={submit} />
    <AppButton
      label="Back to sign in"
      variant="text"
      disabled={loading}
      onPress={onSignIn} />
  </AuthLayout>;
}
