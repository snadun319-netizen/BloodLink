import React, { useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AuthFooterLink, AuthLayout, authStyles as s } from '../components/auth/AuthLayout';
import { AppBottomSheet } from '../components/ui/AppBottomSheet';
import { AppButton, AppTextInput } from '../components/ui';
import { BirthDatePicker } from '../components/BirthDatePicker';
import { useLanguage } from '../i18n';
import { normalizeSriLankanMobile, toLocalSriLankanMobile } from '../utils/phone';
import { birthDateToString, formatBirthDateInput, getBirthDateError, latestBirthDate, parseBirthDate } from '../utils/birthDate';
import { isValidEmail, isValidNic } from '../utils/authValidation';
import { dimensions, radii, spacing, uiColors as c } from '../theme/tokens';
const DISTRICTS = ['Ampara', 'Anuradhapura', 'Badulla', 'Batticaloa', 'Colombo', 'Galle', 'Gampaha', 'Hambantota', 'Jaffna', 'Kalutara', 'Kandy', 'Kegalle', 'Kilinochchi', 'Kurunegala', 'Mannar', 'Matale', 'Matara', 'Monaragala', 'Mullaitivu', 'Nuwara Eliya', 'Polonnaruwa', 'Puttalam', 'Ratnapura', 'Trincomalee', 'Vavuniya'];
type Details = { fullName: string; email: string; phone: string; dob: string; nic: string; district: string };
interface CreateAccountStep1ScreenProps { onBack: () => void; onContinue: (data: Details) => void; onSignIn: () => void; initialData?: Partial<Details>; }
export function CreateAccountStep1Screen({ onBack, onContinue, onSignIn, initialData }: CreateAccountStep1ScreenProps) {
  const { language, t, tDistrict } = useLanguage();
  const [data, setData] = useState<Details>({ fullName: initialData?.fullName || '', email: initialData?.email || '', phone: toLocalSriLankanMobile(initialData?.phone || ''), dob: initialData?.dob || '', nic: initialData?.nic || '', district: initialData?.district || '' });
  const [errors, setErrors] = useState<Partial<Details>>({});
  const [datePicker, setDatePicker] = useState(false);
  const [districtPicker, setDistrictPicker] = useState(false);
  const emailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const phoneRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const dobRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const nicRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  function update(key: keyof Details, value: string) {
    setData(previous => ({ ...previous, [key]: value }));
    setErrors(previous => ({ ...previous, [key]: undefined }));
  }
  function submit() {
    const next: Partial<Details> = {};
    if (!data.fullName.trim() || data.fullName.trim().length > 255 || /[\x00-\x1f\x7f<>]/.test(data.fullName)) next.fullName = t('register.step1.errorFullName');
    if (!isValidEmail(data.email)) next.email = t('login.errorInvalidEmail');
    const phone = normalizeSriLankanMobile(data.phone);
    if (!phone) next.phone = t('register.step1.errorPhone');
    const dobError = getBirthDateError(data.dob, new Date(), language);
    if (dobError) next.dob = dobError;
    if (!isValidNic(data.nic)) next.nic = t('register.step1.errorNic');
    if (!DISTRICTS.includes(data.district)) next.district = t('register.step1.errorDistrict');
    setErrors(next);
    if (Object.keys(next).length || !phone) return;
    onContinue({ ...data, fullName: data.fullName.trim(), email: data.email.trim().toLowerCase(), phone: toLocalSriLankanMobile(phone), nic: data.nic.trim().toUpperCase() });
  }
  const districtDisplay = data.district ? tDistrict(data.district) : t('register.step1.selectDistrict');
  return <AuthLayout
    title={t('register.step1.title')}
    description={t('register.step1.description')}
    onBack={onBack}
    step={1}>
    <AppTextInput
      label={t('register.step1.fullNameLabel')}
      placeholder={t('register.step1.fullNamePlaceholder')}
      value={data.fullName}
      onChangeText={v => update('fullName', v)}
      error={errors.fullName}
      autoComplete="name"
      textContentType="name"
      returnKeyType="next"
      onSubmitEditing={() => emailRef.current?.focus()} />
    <AppTextInput
      ref={emailRef}
      label={t('login.emailLabel')}
      placeholder={t('login.emailPlaceholder')}
      value={data.email}
      onChangeText={v => update('email', v)}
      error={errors.email}
      keyboardType="email-address"
      autoComplete="email"
      autoCapitalize="none"
      returnKeyType="next"
      onSubmitEditing={() => phoneRef.current?.focus()}
      helperText={t('register.step1.emailHelper')} />
    <AppTextInput
      ref={phoneRef}
      label={t('login.phoneLabel')}
      placeholder={t('register.step1.phonePlaceholder')}
      value={data.phone}
      onChangeText={v => update('phone', v)}
      error={errors.phone}
      keyboardType="phone-pad"
      autoComplete="tel"
      returnKeyType="next"
      onSubmitEditing={() => dobRef.current?.focus()} />
    <AppTextInput
      ref={dobRef}
      label={t('register.step1.dobLabel')}
      placeholder={t('register.step1.dobPlaceholder')}
      value={data.dob}
      onChangeText={v => update('dob', formatBirthDateInput(v))}
      error={errors.dob}
      keyboardType="number-pad"
      maxLength={10}
      helperText={t('register.step1.dobHelper')}
      onBlur={() => setErrors(previous => ({ ...previous, dob: getBirthDateError(data.dob, new Date(), language) || undefined }))}
      returnKeyType="next"
      onSubmitEditing={() => nicRef.current?.focus()}
      trailingIcon={<AppButton
        label=""
        accessibilityLabel={t('register.step1.chooseDate')}
        style={{ width: dimensions.touch, paddingHorizontal: 0 }}
        variant="text"
        onPress={() => setDatePicker(true)}
        icon={color => <Ionicons name="calendar-outline" size={20} color={color} />} />} />
    <AppTextInput
      ref={nicRef}
      label={t('register.step1.nicLabel')}
      placeholder={t('register.step1.nicPlaceholder')}
      value={data.nic}
      onChangeText={v => update('nic', v.toUpperCase())}
      autoCapitalize="characters"
      autoCorrect={false}
      error={errors.nic}
      maxLength={12} />
    <View style={{ gap: spacing.sm }}>
      <Text style={s.label}>{t('register.step1.districtLabel')}</Text>
      <AppButton
        label={districtDisplay}
        accessibilityLabel={t('register.step1.districtA11y', { district: districtDisplay })}
        variant="outlined"
        onPress={() => setDistrictPicker(true)}
        icon={color => <Ionicons name="chevron-down" size={18} color={color} />} />{errors.district && <Text accessibilityRole="alert" style={{ ...s.text, color: c.error }}>{errors.district}</Text>}</View>
    <AppButton label={t('common.continue')} onPress={submit} />
    <AuthFooterLink prompt={t('register.alreadyRegistered')} actionLabel={t('common.signIn')} onPress={onSignIn} />
    {datePicker && <BirthDatePicker
      value={parseBirthDate(data.dob) || latestBirthDate()}
      maximumDate={latestBirthDate()}
      onCancel={() => setDatePicker(false)}
      onConfirm={date => {
        update('dob', birthDateToString(date));
        setDatePicker(false);
      }} />}
    <AppBottomSheet
      visible={districtPicker}
      onClose={() => setDistrictPicker(false)}
      accessibilityLabel={t('register.step1.chooseDistrict')}
      maxHeight="78%"
      sheetStyle={styles.sheet}
    >
      <View style={styles.sheetHeader}>
        <Text accessibilityRole="header" style={s.label}>{t('register.step1.chooseYourDistrict')}</Text>
        <AppButton label={t('common.cancel')} variant="text" onPress={() => setDistrictPicker(false)} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled">{DISTRICTS.map(district => <AppButton
        key={district}
        label={tDistrict(district)}
        variant={data.district === district ? 'secondary' : 'text'}
        accessibilityState={{ selected: data.district === district }}
        onPress={() => {
          update('district', district);
          setDistrictPicker(false);
        }} />)}</ScrollView>
    </AppBottomSheet>
  </AuthLayout>;
}
const styles = StyleSheet.create({ sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xs }, sheet: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg } });
