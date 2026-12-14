import React, { useRef, useState } from 'react';
import { AuthError, AuthLayout } from '../components/auth/AuthLayout';
import { PasswordRequirements } from '../components/auth/PasswordRequirements';
import { AppButton, AppPasswordInput, AppStatusBadge } from '../components/ui';
import { resetPassword } from '../services/authService';
import { getPasswordError } from '../utils/password';
interface ResetPasswordStep3ScreenProps { onBack: () => void; onResetComplete: () => void; onSignIn: () => void; email?: string; resetToken?: string; }
export function ResetPasswordStep3Screen({ onBack, onResetComplete, onSignIn, email = '', resetToken }: ResetPasswordStep3ScreenProps) {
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
    if (getPasswordError(password) || password !== confirmation) return;
    if (!resetToken || !email) {
      setError('Go back and verify your reset code first.');
      return;
    }
    pending.current = true;
    setLoading(true);
    try {
      await resetPassword(email, password, confirmation, resetToken);
      setComplete(true);
      setPassword('');
      setConfirmation('');
    }
    catch (err: any) { setError(err.message || 'Could not reset your password. Try again or request a new code.'); }
    finally {
      pending.current = false;
      setLoading(false);
    }
  }
  if (complete) return <AuthLayout title="Password updated" description="Your new password is ready. Sign in again to continue.">
    <AppStatusBadge label="Password reset complete" tone="success" />
    <AppButton label="Back to sign in" onPress={onResetComplete} />
  </AuthLayout>;
  return <AuthLayout
    title="Create a new password"
    description="Choose a password to protect your BloodLink account."
    onBack={loading ? undefined : onBack}
    step={3}
    totalSteps={3}>
    <AppPasswordInput
      label="New password"
      placeholder="Create a new password"
      purpose="new"
      value={password}
      onChangeText={setPassword}
      disabled={loading}
      error={attempted ? getPasswordError(password) : undefined} />
    <PasswordRequirements password={password} />
    <AppPasswordInput
      label="Confirm new password"
      placeholder="Re-enter your new password"
      purpose="new"
      value={confirmation}
      onChangeText={setConfirmation}
      disabled={loading}
      error={attempted && password !== confirmation ? 'Passwords do not match.' : undefined}
      success={!!confirmation && password === confirmation ? 'Passwords match.' : false}
      onSubmitEditing={submit} />
    <AuthError message={error} />
    <AppButton label="Reset password" loading={loading} onPress={submit} />
    <AppButton
      label="Back to sign in"
      variant="text"
      onPress={onSignIn}
      disabled={loading} />
  </AuthLayout>;
}
