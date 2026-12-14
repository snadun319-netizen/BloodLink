import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { AuthError, AuthFooterLink, AuthLayout, authStyles as s } from '../components/auth/AuthLayout';
import { PasswordRequirements } from '../components/auth/PasswordRequirements';
import { AppButton, AppPasswordInput, AppStatusBadge, AppTextInput } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { RegistrationData } from '../types/navigation';
import { normalizeSriLankanMobile } from '../utils/phone';
import { getPasswordError } from '../utils/password';
import { isSupportedBloodGroup } from '../utils/authValidation';
import HomeLocationFields from '../location/HomeLocationFields';
import { HomeLocationValue, isConfirmedHome } from '../location/homeLocation';

interface CreateAccountStep4ScreenProps { onBack: () => void; onSubmit: (docName: string) => void; onSignIn: () => void; bloodGroup?: string; registrationData?: RegistrationData; }
export function CreateAccountStep4Screen({ onBack, onSubmit, onSignIn, bloodGroup, registrationData }: CreateAccountStep4ScreenProps) {
  const { register } = useAuth();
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
      setError('Go back to complete your details and email verification.');
      return;
    }
    if (!isSupportedBloodGroup(group)) {
      setError('Go back and select your blood group.');
      return;
    }
    if (getPasswordError(password) || password !== confirmation) return;
    if (!isConfirmedHome(home) || home.latitude === null || home.longitude === null) {
      setError('Enter your home address and confirm its map pin before registering.');
      return;
    }
    const phone = normalizeSriLankanMobile(registrationData.phone);
    if (!phone) {
      setError('Go back and enter a valid Sri Lankan mobile number.');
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
    } catch (err: any) { setError(err.message || 'Could not create your account. Check your details and try again.'); }
    finally {
      pending.current = false;
      setLoading(false);
    }
  }
  return <AuthLayout
    title="Secure your account"
    description="Create a password to protect your donor information."
    onBack={loading ? undefined : onBack}
    step={4}>
    <AppTextInput
      label="Verified email"
      value={registrationData?.email || ''}
      editable={false}
      helperText="This is the email you will use to sign in." />
    <AppPasswordInput
      label="Password"
      placeholder="Create a password"
      purpose="new"
      value={password}
      onChangeText={setPassword}
      disabled={loading}
      error={attempted ? getPasswordError(password) : undefined} />
    <PasswordRequirements password={password} />
    <AppPasswordInput
      label="Confirm password"
      placeholder="Re-enter your password"
      purpose="new"
      value={confirmation}
      onChangeText={setConfirmation}
      disabled={loading}
      error={attempted && password !== confirmation ? 'Passwords do not match.' : undefined}
      success={!!confirmation && confirmation === password ? 'Passwords match.' : false}
      onSubmitEditing={submit} />
    <HomeLocationFields value={home} district={registrationData?.district} onChange={setHome} disabled={loading} />
    <View style={s.section}>
      <Text style={s.label}>Blood-group document</Text>
      <AppStatusBadge label="Upload unavailable" tone="neutral" />
      <Text style={s.text}>Document upload is not connected in this app. No document will be submitted with your account.</Text>
    </View>
    <AuthError message={error} />
    <AppButton label="Create account" loading={loading} onPress={submit} />
    <AuthFooterLink
      prompt="Already registered?"
      actionLabel="Sign in"
      disabled={loading}
      onPress={onSignIn} />
  </AuthLayout>;
}
