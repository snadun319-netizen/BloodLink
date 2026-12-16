import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { AuthError, AuthFooterLink, AuthLayout, authStyles as s } from '../components/auth/AuthLayout';
import { PasswordRequirements } from '../components/auth/PasswordRequirements';
import { AppButton, AppPasswordInput, AppStatusBadge, AppTextInput } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n';
import { RegistrationData } from '../types/navigation';
import { normalizeSriLankanMobile } from '../utils/phone';
import { getPasswordError } from '../utils/password';
import { isSupportedBloodGroup } from '../utils/authValidation';
import HomeLocationFields from '../location/HomeLocationFields';
import { HomeLocationValue, isConfirmedHome } from '../location/homeLocation';

interface CreateAccountStep4ScreenProps { onBack: () => void; onSubmit: (docName: string) => void; onSignIn: () => void; bloodGroup?: string; registrationData?: RegistrationData; }
export function CreateAccountStep4Screen({ onBack, onSubmit, onSignIn, bloodGroup, registrationData }: CreateAccountStep4ScreenProps) {
  const { register } = useAuth();
  const { language, t, td } = useLanguage();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [home, setHome] = useState<HomeLocationValue>({ address: '', latitude: null, longitude: null, confirmed: false });
  const pending = useRef(false);
  const group = bloodGroup || registrationData?.bloodGroup;
  async function submit() {
    if (pending.current) return;
    setAttempted(true);
    setError(undefined);
    if (!registrationData?.registrationToken || !registrationData.email || !registrationData.fullName || !registrationData.nic || !registrationData.district) {
      setError(t('register.step4.errorIncompleteDetails'));
      return;
    }
    if (!isSupportedBloodGroup(group)) {
      setError(t('register.step4.errorMissingBloodGroup'));
      return;
    }
    if (getPasswordError(password, language) || password !== confirmation) return;
    if (!isConfirmedHome(home) || home.latitude === null || home.longitude === null) {
      setError(t('register.step4.errorHomePinRequired'));
      return;
    }
    const phone = normalizeSriLankanMobile(registrationData.phone);
    if (!phone) {
      setError(t('register.step4.errorInvalidPhone'));
      return;
    }
    pending.current = true;
    setLoading(true);
    try {
      await register({
        fullName: registrationData.fullName, email: registrationData.email.trim().toLowerCase(), phone,
        nic: registrationData.nic, district: registrationData.district, dob: registrationData.dob || undefined,
        address: home.address.trim(), latitude: home.latitude, longitude: home.longitude, homeLocationConfirmed: true,
        bloodGroup: group, password, registrationToken: registrationData.registrationToken
      });
      onSubmit('');
    } catch (err: any) { setError(err.message ? td(err.message) : t('register.step4.errorRegisterFailed')); }
    finally {
      pending.current = false;
      setLoading(false);
    }
  }
  return <AuthLayout
    title={t('register.step4.title')}
    description={t('register.step4.description')}
    onBack={loading ? undefined : onBack}
    step={4}>
    <AppTextInput
      label={t('register.step4.verifiedEmailLabel')}
      value={registrationData?.email || ''}
      editable={false}
      helperText={t('register.step4.verifiedEmailHelper')} />
    <AppPasswordInput
      label={t('login.passwordLabel')}
      placeholder={t('register.step4.createPasswordPlaceholder')}
      purpose="new"
      value={password}
      onChangeText={setPassword}
      disabled={loading}
      error={attempted ? getPasswordError(password, language) : undefined} />
    <PasswordRequirements password={password} />
    <AppPasswordInput
      label={t('register.step4.confirmPasswordLabel')}
      placeholder={t('register.step4.confirmPasswordPlaceholder')}
      purpose="new"
      value={confirmation}
      onChangeText={setConfirmation}
      disabled={loading}
      error={attempted && password !== confirmation ? t('register.step4.passwordsMismatch') : undefined}
      success={!!confirmation && confirmation === password ? t('register.step4.passwordsMatch') : false}
      onSubmitEditing={submit} />
    <HomeLocationFields value={home} district={registrationData?.district} onChange={setHome} disabled={loading} />
    <View style={s.section}>
      <Text style={s.label}>{t('register.step4.docSectionLabel')}</Text>
      <AppStatusBadge label={t('register.step4.docUnavailableBadge')} tone="neutral" />
      <Text style={s.text}>{t('register.step4.docUnavailableText')}</Text>
    </View>
    <AuthError message={error} />
    <AppButton label={t('register.step4.createAccountBtn')} loading={loading} onPress={submit} />
    <AuthFooterLink
      prompt={t('register.alreadyRegistered')}
      actionLabel={t('common.signIn')}
      disabled={loading}
      onPress={onSignIn} />
  </AuthLayout>;
}
