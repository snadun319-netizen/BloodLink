import React, { useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { brandLogo, entry } from '../components/auth/AuthBrand';
import { radii, spacing, typography, uiColors as c } from '../theme/tokens';
import { AuthError, AuthFooterLink } from '../components/auth/AuthLayout';
import { AppButton, AppPasswordInput, AppTextInput } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { LanguageTogglePill, useLanguage } from '../i18n';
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
  const { t, td } = useLanguage();
  const compact = useWindowDimensions().height < 700;
  const [method, setMethod] = useState<'email' | 'phone'>('email');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const passwordInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [invalid, setInvalid] = useState<'identifier' | 'password'>();
  function clearError() {
    setInvalid(undefined);
    setError(undefined);
  }
  const pending = useRef(false);
  async function submit() {
    if (pending.current) return;
    const identifier =
      method === 'email' ? email.trim().toLowerCase() : normalizeSriLankanMobile(phone);
    if (!identifier || (method === 'email' && !isValidEmail(identifier))) {
      setInvalid('identifier');
      setError(
        method === 'email'
          ? t('login.errorInvalidEmail')
          : t('login.errorInvalidPhone'),
      );
      return;
    }
    if (!password) {
      setInvalid('password');
      setError(t('login.errorEnterPassword'));
      return;
    }
    pending.current = true;
    setLoading(true);
    clearError();
    try {
      if (method === 'email') await signInWithEmail(identifier, password);
      else await signInWithPhone(identifier, password);
      onSignIn(method, { phone, email });
    } catch (err: any) {
      setError(err.message ? td(err.message) : t('login.errorFailed'));
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={entry.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="light-content" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={entry.scroll}
      >
        <SafeAreaView edges={['top', 'left', 'right']} style={s.header}>
          <View style={[entry.content, s.headerContent, compact && s.compactHeader]}>
            <Image source={brandLogo} style={s.mark} resizeMode="contain" accessible={false} />
            <View style={[s.topBar, compact && { marginBottom: spacing.xs }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.back')}
                disabled={loading}
                onPress={onBack}
                style={({ pressed }) => [
                  s.back,
                  pressed && s.pressed,
                ]}
              >
                <Ionicons name="arrow-back" size={23} color={c.surface} />
              </Pressable>
              <LanguageTogglePill tone="light" />
            </View>
            <Text accessibilityRole="header" style={s.title}>
              {t('login.title')}
            </Text>
            <Text style={s.subtitle}>{t('login.subtitle')}</Text>
          </View>
        </SafeAreaView>
        <SafeAreaView edges={['bottom', 'left', 'right']} style={[entry.sheet, s.sheet]}>
          <View style={[entry.content, s.form, compact && s.compactForm]}>
            <View style={s.methods}>
              {(['email', 'phone'] as const).map((type) => (
                <AppButton
                  key={type}
                  label={type === 'phone' ? t('login.methodPhone') : t('login.methodEmail')}
                  icon={(color) => (
                    <Ionicons
                      name={type === 'phone' ? 'call-outline' : 'mail-outline'}
                      size={18}
                      color={color}
                    />
                  )}
                  accessibilityState={{ selected: method === type }}
                  variant={method === type ? 'primary' : 'text'}
                  disabled={loading}
                  style={s.method}
                  onPress={() => {
                    setMethod(type);
                    clearError();
                  }}
                />
              ))}
            </View>
            <AppTextInput
              key={method}
              label={method === 'email' ? t('login.emailLabel') : t('login.phoneLabel')}
              placeholder={method === 'email' ? t('login.emailPlaceholder') : t('login.phonePlaceholder')}
              keyboardType={method === 'email' ? 'email-address' : 'phone-pad'}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={method === 'email' ? 'email' : 'tel'}
              leadingIcon={
                method === 'email' ? (
                  <Ionicons name="mail-outline" size={19} color={c.textSecondary} style={s.icon} />
                ) : (
                  <Text style={s.prefix}>+94</Text>
                )
              }
              value={method === 'email' ? email : phone}
              onChangeText={(value) => {
                clearError();
                if (method === 'email') setEmail(value);
                else {
                  const normalized = normalizeSriLankanMobile(value);
                  setPhone(
                    normalized
                      ? normalized.slice(3).replace(/(\d{2})(\d{3})(\d{4})/, '$1 $2 $3')
                      : value,
                  );
                }
              }}
              returnKeyType="next"
              onSubmitEditing={() => passwordInput.current?.focus()}
              error={invalid === 'identifier' ? error : undefined}
              disabled={loading}
            />
            <View>
              <AppPasswordInput
                ref={passwordInput}
                label={t('login.passwordLabel')}
                placeholder={t('login.passwordPlaceholder')}
                leadingIcon={
                  <Ionicons
                    name="lock-closed-outline"
                    size={19}
                    color={c.textSecondary}
                    style={s.icon}
                  />
                }
                value={password}
                onChangeText={(value) => {
                  clearError();
                  setPassword(value);
                }}
                error={invalid === 'password' ? error : undefined}
                disabled={loading}
                onSubmitEditing={submit}
                returnKeyType="go"
              />
              <AppButton
                label={t('login.forgotPassword')}
                variant="text"
                onPress={onForgotPassword}
                disabled={loading}
                style={s.forgot}
              />
            </View>
            <AuthError message={invalid ? undefined : error} />
            <AppButton label={t('common.signInTitle')} style={entry.action} loading={loading} onPress={submit} />
            <View style={s.privacy}>
              <Ionicons name="shield-checkmark-outline" size={17} color={c.textSecondary} />
              <Text style={s.note}>{t('login.privacyNote')}</Text>
            </View>
            <View style={s.footer}>
              <AuthFooterLink
                prompt={t('login.newToBloodLink')}
                actionLabel={t('login.createAccount')}
                onPress={onRegister}
                disabled={loading}
              />
            </View>
          </View>
        </SafeAreaView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  header: { overflow: 'hidden' },
  headerContent: { paddingTop: spacing.lg, paddingBottom: spacing.section },
  compactHeader: { paddingTop: spacing.sm, paddingBottom: spacing.lg },
  compactForm: { paddingTop: spacing.lg, gap: spacing.md },
  mark: {
    position: 'absolute',
    right: -32,
    top: -24,
    width: 174,
    height: 210,
    tintColor: c.surface,
    opacity: 0.09,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: '#ffffff24',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pressed: { backgroundColor: c.pressed },
  title: { ...typography.display, color: c.surface },
  subtitle: { ...typography.body, color: c.soft, marginTop: spacing.xs },
  sheet: { flexGrow: 1 },
  form: { flexGrow: 1, paddingTop: spacing.section, paddingBottom: spacing.lg, gap: spacing.xl },
  methods: {
    flexDirection: 'row',
    backgroundColor: c.background,
    padding: spacing.xs,
    borderRadius: radii.panel,
  },
  method: { flex: 1, minHeight: 44, paddingVertical: spacing.sm, paddingHorizontal: spacing.sm },
  icon: { marginRight: spacing.sm },
  prefix: {
    ...typography.label,
    color: c.text,
    paddingRight: spacing.md,
    marginRight: spacing.sm,
    borderRightWidth: 1,
    borderColor: c.divider,
  },
  forgot: { alignSelf: 'flex-end', paddingHorizontal: spacing.xs },
  privacy: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
  },
  note: { ...typography.caption, color: c.textSecondary, flexShrink: 1 },
  footer: { marginTop: 'auto' },
});
