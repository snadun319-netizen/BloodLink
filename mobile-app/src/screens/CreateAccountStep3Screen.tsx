import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, TextInput } from 'react-native';
import { AuthError, AuthFooterLink, AuthLayout, authStyles as s } from '../components/auth/AuthLayout';
import { OtpInput } from '../components/auth/OtpInput';
import { AppButton, AppStatusBadge } from '../components/ui';
import { useLanguage } from '../i18n';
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
  const { language, t, td } = useLanguage();
  const cleanEmail = email.trim().toLowerCase();
  const hasContactDetails = !!cleanEmail && !!normalizeSriLankanMobile(phone);
  const [code, setCode] = useState('');
  const [sentAt, setSentAt] = useState(initialSentAt);
  const [now, setNow] = useState(Date.now);
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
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
      if (mounted.current) setErrorMessage(error.message ? td(error.message) : t('register.step3.errorSendCode'));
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
      setErrorMessage(hasSentCode ? t('register.step3.errorEnter6Digits') : t('register.step3.errorRequestFirst'));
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
        setErrorMessage(t('register.step3.errorVerificationFailed'));
      }
    } catch (error: any) {
      if (mounted.current) setErrorMessage(error.message ? td(error.message) : t('register.step3.errorInvalidCode'));
    } finally {
      requestInProgress.current = false;
      if (mounted.current) setIsVerifying(false);
    }
  };

  return <AuthLayout
    title={t('register.step3.title')}
    description={verified ? t('register.step3.verifiedDescription') : t('register.step3.enterCodeDescription', { email: maskRegistrationEmail(cleanEmail, language) })}
    onBack={busy ? undefined : onBack}
    step={3}>
    {verified ? <AppStatusBadge label={t('register.step3.emailVerifiedBadge')} tone="success" /> : <>
      <OtpInput
        ref={inputRef}
        value={code}
        onChangeText={value => {
          setCode(value);
          setErrorMessage(null);
        }}
        disabled={busy || !hasSentCode}
        onSubmit={handleVerify} />
      <Text accessibilityLiveRegion="polite" style={s.text}>{isSending ? t('register.step3.sendingCode') : hasSentCode ? t('register.step3.checkInbox') : sentAt ? t('register.step3.codeExpired') : t('register.step3.requestToVerify')}</Text>
      <AppButton
        label={resendSeconds > 0 ? t('register.step3.resendIn', { seconds: resendSeconds }) : t('register.step3.resendCode')}
        variant="text"
        disabled={busy || resendSeconds > 0 || !hasContactDetails}
        onPress={handleSendCode} />
    </>}
    <AuthError message={errorMessage} />
    {!hasContactDetails && <AuthError message={t('register.step3.missingContactError')} />}
    <AppButton
      label={verified ? t('common.continue') : t('register.step3.verifyEmail')}
      loading={isVerifying}
      disabled={isSending || !hasContactDetails}
      onPress={handleVerify} />
    <AuthFooterLink
      prompt={t('register.alreadyRegistered')}
      actionLabel={t('common.signIn')}
      disabled={busy}
      onPress={onSignIn} />
  </AuthLayout>;
};
