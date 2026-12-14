import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, TextInput } from 'react-native';
import { AuthError, AuthFooterLink, AuthLayout, authStyles as s } from '../components/auth/AuthLayout';
import { OtpInput } from '../components/auth/OtpInput';
import { AppButton, AppStatusBadge } from '../components/ui';
import { sendRegistrationOtp, verifyRegistrationOtp } from '../services/authService';
import { normalizeSriLankanMobile } from '../utils/phone';
import { maskRegistrationEmail, registrationCodeIsCurrent, registrationProofIsCurrent, registrationResendSeconds } from '../utils/registration';
interface CreateAccountStep3ScreenProps {
  onBack: () => void;
  onContinue: (registrationToken: string, email: string) => void;
  onSignIn: () => void;
  email: string;
  phone: string;
  initialSentAt?: number;
  initialToken?: string;
  initialVerifiedAt?: number;
  onCodeSent: (sentAt: number) => void;
}

export const CreateAccountStep3Screen: React.FC<CreateAccountStep3ScreenProps> = ({
  onBack,
  onContinue,
  onSignIn,
  email,
  phone,
  initialSentAt,
  initialToken,
  initialVerifiedAt,
  onCodeSent,
}) => {
  const cleanEmail = email.trim().toLowerCase();
  const hasContactDetails = !!cleanEmail && !!normalizeSriLankanMobile(phone);
  const [code, setCode] = useState('');
  const [sentAt, setSentAt] = useState(initialSentAt);
  const [now, setNow] = useState(Date.now);
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inputRef = useRef<TextInput>(null);
  const mounted = useRef(false);
  const autoSendStarted = useRef(false);
  const requestInProgress = useRef(false);
  const verified = registrationProofIsCurrent(initialToken, initialVerifiedAt, now);
  const hasSentCode = registrationCodeIsCurrent(sentAt, now);
  const resendSeconds = __DEV__ ? 0 : registrationResendSeconds(sentAt, now);
  const busy = isSending || isVerifying;

  useEffect(() => {
    mounted.current = true;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      mounted.current = false;
      clearInterval(timer);
    };
  }, []);

  const handleSendCode = useCallback(async () => {
    if (!hasContactDetails || requestInProgress.current) return;
    requestInProgress.current = true;
    setIsSending(true);
    setErrorMessage(null);
    try {
      await sendRegistrationOtp(cleanEmail, 'email');
      if (!mounted.current) return;
      const timestamp = Date.now();
      setSentAt(timestamp);
      setNow(timestamp);
      setCode('');
      onCodeSent(timestamp);
      inputRef.current?.focus();
    } catch (error: any) {
      if (mounted.current) setErrorMessage(error.message || 'Could not send your code. Please try again.');
    } finally {
      requestInProgress.current = false;
      if (mounted.current) setIsSending(false);
    }
  }, [cleanEmail, hasContactDetails, onCodeSent]);

  useEffect(() => {
    if (!hasContactDetails || hasSentCode || verified || autoSendStarted.current) return;
    autoSendStarted.current = true;
    void handleSendCode();
  }, [handleSendCode, hasContactDetails, hasSentCode, verified]);

  useEffect(() => {
    if (hasSentCode && !verified && !busy) inputRef.current?.focus();
  }, [hasSentCode, verified, busy]);

  const handleVerify = async () => {
    if (requestInProgress.current || !hasContactDetails) return;
    if (verified && initialToken) {
      onContinue(initialToken, cleanEmail);
      return;
    }
    if (!hasSentCode || code.length !== 6) {
      setErrorMessage(hasSentCode ? 'Enter all 6 digits of the verification code.' : 'Request a new verification code first.');
      return;
    }
    requestInProgress.current = true;
    setIsVerifying(true);
    setErrorMessage(null);
    try {
      const result = await verifyRegistrationOtp(cleanEmail, 'email', code);
      if (!mounted.current) return;
      if (result.verified && result.registrationToken) {
        onContinue(result.registrationToken, cleanEmail);
      } else {
        setErrorMessage('Verification failed. Please check the code.');
      }
    } catch (error: any) {
      if (mounted.current) setErrorMessage(error.message || 'Invalid code. Please try again.');
    } finally {
      requestInProgress.current = false;
      if (mounted.current) setIsVerifying(false);
    }
  };

  return <AuthLayout
    title="Verify your email"
    description={verified ? 'Your email is verified. Continue to secure your account.' : `Enter the six-digit code sent to ${maskRegistrationEmail(cleanEmail)}.`}
    onBack={busy ? undefined : onBack}
    step={3}>
    {verified ? <AppStatusBadge label="Email verified" tone="success" /> : <>
      <OtpInput
        ref={inputRef}
        value={code}
        onChangeText={value => {
          setCode(value);
          setErrorMessage(null);
        }}
        disabled={busy || !hasSentCode}
        onSubmit={handleVerify} />
      <Text accessibilityLiveRegion="polite" style={s.text}>{isSending ? 'Sending your code…' : hasSentCode ? 'Check your inbox or spam folder.' : sentAt ? 'Your code has expired. Request a new code below.' : 'Request a code to verify your email.'}</Text>
      <AppButton
        label={resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend code'}
        variant="text"
        disabled={busy || resendSeconds > 0 || !hasContactDetails}
        onPress={handleSendCode} />
    </>}
    <AuthError message={errorMessage} />
    {!hasContactDetails && <AuthError message="Go back and complete your email and mobile number." />}
    <AppButton
      label={verified ? 'Continue' : 'Verify email'}
      loading={isVerifying}
      disabled={isSending || !hasContactDetails}
      onPress={handleVerify} />
    <AuthFooterLink
      prompt="Already registered?"
      actionLabel="Sign in"
      disabled={busy}
      onPress={onSignIn} />
  </AuthLayout>;
};
