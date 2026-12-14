import React, { useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AuthFooterLink, AuthLayout, authStyles as s } from '../components/auth/AuthLayout';
import { AppButton, AppTextInput } from '../components/ui';
import { BirthDatePicker } from '../components/BirthDatePicker';
import { normalizeSriLankanMobile, toLocalSriLankanMobile } from '../utils/phone';
import { birthDateToString, formatBirthDateInput, getBirthDateError, latestBirthDate, parseBirthDate } from '../utils/birthDate';
import { isValidEmail, isValidNic } from '../utils/authValidation';
import { dimensions, radii, spacing, uiColors as c } from '../theme/tokens';
const DISTRICTS = ['Ampara', 'Anuradhapura', 'Badulla', 'Batticaloa', 'Colombo', 'Galle', 'Gampaha', 'Hambantota', 'Jaffna', 'Kalutara', 'Kandy', 'Kegalle', 'Kilinochchi', 'Kurunegala', 'Mannar', 'Matale', 'Matara', 'Monaragala', 'Mullaitivu', 'Nuwara Eliya', 'Polonnaruwa', 'Puttalam', 'Ratnapura', 'Trincomalee', 'Vavuniya'];
type Details = { fullName: string; email: string; phone: string; dob: string; nic: string; district: string };
interface CreateAccountStep1ScreenProps { onBack: () => void; onContinue: (data: Details) => void; onSignIn: () => void; initialData?: Partial<Details>; }
export function CreateAccountStep1Screen({ onBack, onContinue, onSignIn, initialData }: CreateAccountStep1ScreenProps) {
  const [data, setData] = useState<Details>({ fullName: initialData?.fullName || '', email: initialData?.email || '', phone: toLocalSriLankanMobile(initialData?.phone || ''), dob: initialData?.dob || '', nic: initialData?.nic || '', district: initialData?.district || '' });
  const [errors, setErrors] = useState<Partial<Details>>({});
  const [datePicker, setDatePicker] = useState(false);
  const [districtPicker, setDistrictPicker] = useState(false);
  const emailRef = useRef<TextInput>(null), phoneRef = useRef<TextInput>(null), dobRef = useRef<TextInput>(null), nicRef = useRef<TextInput>(null);
  function update(key: keyof Details, value: string) {
    setData(previous => ({ ...previous, [key]: value }));
    setErrors(previous => ({ ...previous, [key]: undefined }));
  }
  function submit() {
    const next: Partial<Details> = {};
    if (!data.fullName.trim() || data.fullName.trim().length > 255 || /[\x00-\x1f\x7f<>]/.test(data.fullName)) next.fullName = 'Enter your full name without special markup.';
    if (!isValidEmail(data.email)) next.email = 'Enter a valid email address.';
    const phone = normalizeSriLankanMobile(data.phone);
    if (!phone) next.phone = 'Enter a valid Sri Lankan mobile number, e.g. 077 123 4567.';
    const dobError = getBirthDateError(data.dob);
    if (dobError) next.dob = dobError;
    if (!isValidNic(data.nic)) next.nic = 'Use 9 digits followed by V or X, or your 12-digit NIC.';
    if (!DISTRICTS.includes(data.district)) next.district = 'Select your district.';
    setErrors(next);
    if (Object.keys(next).length || !phone) return;
    onContinue({ ...data, fullName: data.fullName.trim(), email: data.email.trim().toLowerCase(), phone: toLocalSriLankanMobile(phone), nic: data.nic.trim().toUpperCase() });
  }
  return <AuthLayout
    title="Become a donor"
    description="Start with your personal details. All fields are required unless marked optional."
    onBack={onBack}
    step={1}>
    <AppTextInput
      label="Full name"
      placeholder="Your full name"
      value={data.fullName}
      onChangeText={v => update('fullName', v)}
      error={errors.fullName}
      autoComplete="name"
      textContentType="name"
      returnKeyType="next"
      onSubmitEditing={() => emailRef.current?.focus()} />
    <AppTextInput
      ref={emailRef}
      label="Email address"
      placeholder="you@example.com"
      value={data.email}
      onChangeText={v => update('email', v)}
      error={errors.email}
      keyboardType="email-address"
      autoComplete="email"
      autoCapitalize="none"
      returnKeyType="next"
      onSubmitEditing={() => phoneRef.current?.focus()}
      helperText="We will send a verification code to this email." />
    <AppTextInput
      ref={phoneRef}
      label="Mobile number"
      placeholder="077 123 4567"
      value={data.phone}
      onChangeText={v => update('phone', v)}
      error={errors.phone}
      keyboardType="phone-pad"
      autoComplete="tel"
      returnKeyType="next"
      onSubmitEditing={() => dobRef.current?.focus()} />
    <AppTextInput
      ref={dobRef}
      label="Date of birth (optional)"
      placeholder="YYYY-MM-DD"
      value={data.dob}
      onChangeText={v => update('dob', formatBirthDateInput(v))}
      error={errors.dob}
      keyboardType="number-pad"
      maxLength={10}
      helperText="You must be at least 16 to create an account."
      onBlur={() => setErrors(previous => ({ ...previous, dob: getBirthDateError(data.dob) || undefined }))}
      returnKeyType="next"
      onSubmitEditing={() => nicRef.current?.focus()}
      trailingIcon={<AppButton
        label=""
        accessibilityLabel="Choose date"
        style={{ width: dimensions.touch, paddingHorizontal: 0 }}
        variant="text"
        onPress={() => setDatePicker(true)}
        icon={color => <Ionicons name="calendar-outline" size={20} color={color} />} />} />
    <AppTextInput
      ref={nicRef}
      label="NIC number"
      placeholder="9 digits + V/X, or 12 digits"
      value={data.nic}
      onChangeText={v => update('nic', v.toUpperCase())}
      autoCapitalize="characters"
      autoCorrect={false}
      error={errors.nic}
      maxLength={12} />
    <View style={{ gap: spacing.sm }}>
      <Text style={s.label}>District</Text>
      <AppButton
        label={data.district || 'Select district'}
        accessibilityLabel={`District: ${data.district || 'Select district'}`}
        variant="outlined"
        onPress={() => setDistrictPicker(true)}
        icon={color => <Ionicons name="chevron-down" size={18} color={color} />} />{errors.district && <Text accessibilityRole="alert" style={{ ...s.text, color: c.error }}>{errors.district}</Text>}</View>
    <AppButton label="Continue" onPress={submit} />
    <AuthFooterLink prompt="Already registered?" actionLabel="Sign in" onPress={onSignIn} />
    {datePicker && <BirthDatePicker
      value={parseBirthDate(data.dob) || latestBirthDate()}
      maximumDate={latestBirthDate()}
      onCancel={() => setDatePicker(false)}
      onConfirm={date => {
        update('dob', birthDateToString(date));
        setDatePicker(false);
      }} />}
    <Modal
      visible={districtPicker}
      transparent
      animationType="fade"
      onRequestClose={() => setDistrictPicker(false)}
      accessibilityLabel="Choose district">
      <SafeAreaView style={styles.overlay}>
        <View accessibilityViewIsModal style={styles.sheet}>
          <Text accessibilityRole="header" style={s.label}>Choose your district</Text>
          <AppButton label="Cancel" variant="text" onPress={() => setDistrictPicker(false)} />
          <ScrollView keyboardShouldPersistTaps="handled">{DISTRICTS.map(district => <AppButton
            key={district}
            label={district}
            variant={data.district === district ? 'secondary' : 'text'}
            accessibilityState={{ selected: data.district === district }}
            onPress={() => {
              update('district', district);
              setDistrictPicker(false);
            }} />)}</ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  </AuthLayout>;
}
const styles = StyleSheet.create({ overlay: { flex: 1, backgroundColor: c.overlay, justifyContent: 'center', padding: spacing.lg }, sheet: { width: '100%', maxWidth: dimensions.dialog, maxHeight: '85%', alignSelf: 'center', backgroundColor: c.surface, padding: spacing.lg, borderRadius: radii.panel, gap: spacing.sm } });
