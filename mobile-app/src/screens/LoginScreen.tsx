import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { AuthError, AuthLayout, authStyles as s } from '../components/auth/AuthLayout';
import { AppButton, AppPasswordInput, AppTextInput } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { normalizeSriLankanMobile } from '../utils/phone';
import { isValidEmail } from '../utils/authValidation';

interface LoginScreenProps {
  onBack: () => void;
  onSignIn: (method: 'phone' | 'email', credentials: any) => void;
  onForgotPassword: () => void;
  onRegister: () => void;
}
export function LoginScreen({ onBack, onSignIn, onForgotPassword, onRegister }: LoginScreenProps) {
  const { signInWithEmail, signInWithPhone } = useAuth();
  const [method, setMethod] = useState<'email' | 'phone'>('email');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const pending = useRef(false);
  async function submit() {
    if (pending.current) return;
    const identifier = method === 'email' ? email.trim().toLowerCase() : normalizeSriLankanMobile(phone);
    if (!identifier || (method === 'email' && !isValidEmail(identifier))) {
      setError(method === 'email' ? 'Enter a valid email address.' : 'Enter a valid Sri Lankan mobile number, e.g. 077 123 4567.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    pending.current = true;
    setLoading(true);
    setError(undefined);
    try {
      if (method === 'email') await signInWithEmail(identifier, password);
      else await signInWithPhone(identifier, password);
      onSignIn(method, { phone, email });
    } catch (err: any) { setError(err.message || 'Could not sign in. Check your details and try again.'); }
    finally {
      pending.current = false;
      setLoading(false);
    }
  }
  return <AuthLayout title="Welcome back" description="Sign in to manage your donations and stay connected to requests." onBack={loading ? undefined : onBack}>
    <View style={s.row}>{(['email', 'phone'] as const).map(type => <AppButton
      key={type}
      label={type === 'phone' ? 'Phone' : 'Email'}
      accessibilityState={{ selected: method === type }}
      variant={method === type ? 'secondary' : 'text'}
      disabled={loading}
      onPress={() => {
        setMethod(type);
        setError(undefined);
      }}
      style={{ flex: 1 }} />)}</View>
    {method === 'phone' ? <AppTextInput
      label="Mobile number"
      placeholder="077 123 4567"
      keyboardType="phone-pad"
      autoComplete="tel"
      value={phone}
      onChangeText={setPhone}
      disabled={loading}
      helperText="Use your registered Sri Lankan mobile number." />
      : <AppTextInput
        label="Email address"
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        value={email}
        onChangeText={setEmail}
        disabled={loading} />}
    <AppPasswordInput
      label="Password"
      placeholder="Enter your password"
      value={password}
      onChangeText={setPassword}
      disabled={loading}
      onSubmitEditing={submit}
      returnKeyType="go" />
    <AppButton
      label="Forgot password?"
      variant="text"
      onPress={onForgotPassword}
      disabled={loading}
      style={{ alignSelf: 'flex-end' }} />
    <AuthError message={error} />
    <AppButton label="Sign In" loading={loading} onPress={submit} />
    <View style={s.section}>
      <Text style={s.text}>New to BloodLink?</Text>
      <AppButton
        label="Create an account"
        variant="outlined"
        onPress={onRegister}
        disabled={loading} />
    </View>
  </AuthLayout>;
}
