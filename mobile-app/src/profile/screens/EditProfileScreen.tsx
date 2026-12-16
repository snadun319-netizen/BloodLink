import { Ionicons } from '@expo/vector-icons';
import { typography } from '../../theme/tokens';
import React, { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ColorPalette, radius, useTheme } from '../theme';
import { DonorProfile, EditableProfileFields } from '../types/profile';
import { isValidSriLankanMobile } from '../utils/format';
import { useLanguage } from '../../i18n';
import HomeLocationFields from '../../location/HomeLocationFields';
import { HomeLocationValue, isConfirmedHome } from '../../location/homeLocation';

const DISTRICTS = [
    'Ampara', 'Anuradhapura', 'Badulla', 'Batticaloa', 'Colombo', 'Galle', 'Gampaha',
    'Hambantota', 'Jaffna', 'Kalutara', 'Kandy', 'Kegalle', 'Kilinochchi', 'Kurunegala',
    'Mannar', 'Matale', 'Matara', 'Monaragala', 'Mullaitivu', 'Nuwara Eliya',
    'Polonnaruwa', 'Puttalam', 'Ratnapura', 'Trincomalee', 'Vavuniya',
];

interface Props {
    profile: DonorProfile;
    onSave: (fields: EditableProfileFields) => Promise<void>;
    onClose: () => void;
}

export default function EditProfileScreen({ profile, onSave, onClose }: Props) {
    const { colors } = useTheme();
    const { t, td, tDistrict } = useLanguage();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const [fullName, setFullName] = useState(profile.fullName);
    const [phone, setPhone] = useState(profile.phone);
    const [district, setDistrict] = useState(profile.district || '');
    const [errors, setErrors] = useState<{ fullName?: string; phone?: string; district?: string }>({});
    const [saveError, setSaveError] = useState('');
    const [saving, setSaving] = useState(false);
    const [home, setHome] = useState<HomeLocationValue>({ address: profile.address || '', latitude: profile.latitude ?? null,
        longitude: profile.longitude ?? null, confirmed: !!profile.homeLocationConfirmedAt });
    const [homeChanged, setHomeChanged] = useState(false);

    const validate = (): boolean => {
        const next: { fullName?: string; phone?: string; district?: string } = {};
        if (fullName.trim().length < 3) next.fullName = t('editProfile.errorFullName');
        if (!isValidSriLankanMobile(phone)) next.phone = t('editProfile.errorPhone');
        if (profile.district && !district) next.district = t('editProfile.errorDistrict');
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const handleSave = async () => {
        if (saving) return;
        setSaveError('');
        if (!validate()) return;
        if (homeChanged && !isConfirmedHome(home)) { setSaveError(t('editProfile.errorConfirmHome')); return; }
        setSaving(true);
        try {
            await onSave({ fullName: fullName.trim(), phone: phone.trim(), district: district.trim(),
                ...(homeChanged ? { address: home.address.trim(), latitude: home.latitude, longitude: home.longitude, homeLocationConfirmed: true } : {}) });
            onClose();
        } catch (e) {
            setSaveError(e instanceof Error ? td(e.message) : t('editProfile.errorSaveFailed'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe} edges={['top']}>
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <View style={styles.titleRow}>
                    <Pressable onPress={onClose} disabled={saving} style={styles.backButton} accessibilityRole="button" accessibilityLabel={t('common.goBack')}>
                        <Ionicons name="chevron-back" size={22} color={colors.text} />
                    </Pressable>
                    <Text style={styles.title}>{t('editProfile.title')}</Text>
                    <View style={{ width: 44 }} />
                </View>

                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    <Text style={styles.label}>{t('profile.fullName')}</Text>
                    <TextInput
                        value={fullName}
                        onChangeText={setFullName}
                        style={[styles.input, errors.fullName && styles.inputError]}
                        placeholder={t('register.step1.fullNamePlaceholder')}
                        placeholderTextColor={colors.textMuted}
                        autoCapitalize="words"
                        accessibilityLabel={t('profile.fullName')}
                        maxLength={255}
                        editable={!saving}
                    />
                    {errors.fullName && <Text style={styles.error}>{errors.fullName}</Text>}

                    <Text style={styles.label}>{t('profile.mobileNumber')}</Text>
                    <TextInput
                        value={phone}
                        onChangeText={setPhone}
                        style={[styles.input, errors.phone && styles.inputError]}
                        placeholder={t('register.step1.phonePlaceholder')}
                        placeholderTextColor={colors.textMuted}
                        keyboardType="phone-pad"
                        accessibilityLabel={t('profile.mobileNumber')}
                        editable={!saving}
                    />
                    {errors.phone && <Text style={styles.error}>{errors.phone}</Text>}

                    <Text style={styles.label}>{t('editProfile.districtOptional')}</Text>
                    <Text style={styles.hint}>
                        {t('editProfile.districtHint')}
                    </Text>
                    <View style={styles.chips}>
                        {DISTRICTS.map((d) => {
                            const selected = d === district;
                            return (
                                <Pressable
                                    key={d}
                                    onPress={() => setDistrict(selected ? '' : d)}
                                    style={[styles.chip, selected && styles.chipSelected]}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                    disabled={saving}
                                >
                                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{tDistrict(d)}</Text>
                                </Pressable>
                            );
                        })}
                    </View>

                    {errors.district && <Text style={styles.error}>{errors.district}</Text>}

                    <HomeLocationFields value={home} district={district} disabled={saving} onChange={value => { setHome(value); setHomeChanged(true); setSaveError(''); }} />

                    <Text style={styles.label}>{t('requestDetail.bloodGroup')}</Text>
                    <View style={styles.readonly}>
                        <Text style={styles.readonlyValue}>{profile.bloodGroup}</Text>
                        <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
                    </View>
                    <Text style={styles.hint}>
                        {t('editProfile.bloodGroupHint')}
                    </Text>

                    {saveError ? <Text accessibilityRole="alert" style={styles.error}>{saveError}</Text> : null}
                    <Pressable
                        onPress={handleSave}
                        disabled={saving}
                        style={[styles.saveButton, saving && { opacity: 0.6 }]}
                        accessibilityRole="button"
                    >
                        {saving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.saveText}>{t('common.saveChanges')}</Text>}
                    </Pressable>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const createStyles = (c: ColorPalette) =>
    StyleSheet.create({
        safe: { flex: 1, backgroundColor: c.background },
        titleRow: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 20,
            paddingTop: 8,
            paddingBottom: 12,
        },
        backButton: {
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: c.card,
            borderWidth: 1,
            borderColor: c.border,
            alignItems: 'center',
            justifyContent: 'center',
        },
        title: { fontSize: 18, fontWeight: '700', color: c.text },
        content: { padding: 20, paddingBottom: 40 },
        label: { fontSize: 13, fontWeight: '600', color: c.text, marginTop: 16, marginBottom: 8 },
        hint: { fontSize: 12, lineHeight: 18, color: c.textMuted, marginBottom: 10 },
        input: {
            backgroundColor: c.card,
            borderWidth: 1,
            borderColor: c.border,
            borderRadius: radius.md,
            paddingHorizontal: 14,
            paddingVertical: 12,
            ...typography.inputText,
            color: c.text,
        },
        inputError: { borderColor: c.danger },
        error: { color: c.danger, ...typography.timestamp, marginTop: 6 },
        chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
        chip: {
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: radius.pill,
            backgroundColor: c.card,
            borderWidth: 1,
            borderColor: c.border,
        },
        chipSelected: { backgroundColor: c.primary, borderColor: c.primary },
        chipText: { fontSize: 13, color: c.text },
        chipTextSelected: { color: c.onPrimary, fontWeight: '600' },
        readonly: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: c.card,
            borderWidth: 1,
            borderColor: c.border,
            borderRadius: radius.md,
            paddingHorizontal: 14,
            paddingVertical: 14,
        },
        readonlyValue: { fontSize: 15, fontWeight: '600', color: c.text },
        saveButton: {
            backgroundColor: c.primary,
            borderRadius: radius.md,
            paddingVertical: 15,
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 24,
        },
        saveText: { color: c.onPrimary, ...typography.button },
    });
