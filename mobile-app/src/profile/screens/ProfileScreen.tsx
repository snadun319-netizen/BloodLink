import { Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { CurrentLocationPreference } from '../../location/CurrentLocationContext';
import { LanguagePreferenceSection, useLanguage } from '../../i18n';
import { typography } from '../../theme/tokens';
import * as DocumentPicker from 'expo-document-picker';
import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    View,
} from 'react-native';
import { AppCenterModal } from '../../components/ui/AppCenterModal';
import { SafeAreaView } from 'react-native-safe-area-context';
import DonorBottomNav, { DonorTab } from '../../components/DonorBottomNav';
import { ProfileHeaderCard, VerificationSection } from '../components';
import { ProfileState } from '../hooks/useProfile';
import { profileColors as colors } from '../components/profilePresentation';
import { daysUntilCalendarDate, formatDate } from '../utils/format';
import { HealthAlertDetailModal } from '../../notifications/components/HealthAlertDetailModal';
import {
    ActiveClinicalRestriction,
    PrivateHealthMessage,
    fetchDonorHealthAlerts,
} from '../../notifications/services/notificationsService';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

interface Props {
    state: ProfileState;
    onBack: () => void;
    onNavigateTab: (tab: DonorTab) => void;
    onEdit: () => void;
    onSignOut: () => Promise<void>;
    isAuthenticated?: boolean;
    onSignIn?: () => void;
}

export default function ProfileScreen({
    state,
    onBack,
    onNavigateTab,
    onEdit,
    onSignOut,
    isAuthenticated = true,
    onSignIn,
}: Props) {
    const { language, t, td, tDistrict } = useLanguage();
    const [availabilityBusy, setAvailabilityBusy] = useState(false);
    const [availabilityFeedback, setAvailabilityFeedback] = useState('');
    const [availabilityFailed, setAvailabilityFailed] = useState(false);
    const availabilityInFlight = useRef(false);
    const [signOutVisible, setSignOutVisible] = useState(false);
    const [signOutBusy, setSignOutBusy] = useState(false);
    const [signOutError, setSignOutError] = useState('');
    const signOutInFlight = useRef(false);
    const [healthAlerts, setHealthAlerts] = useState<PrivateHealthMessage[]>([]);
    const [restrictions, setRestrictions] = useState<ActiveClinicalRestriction[]>([]);
    const [healthAlertsLoading, setHealthAlertsLoading] = useState(false);
    const [selectedAlert, setSelectedAlert] = useState<PrivateHealthMessage | null>(null);
    const [campConsent, setCampConsent] = useState(false);
    const [campConsentBusy, setCampConsentBusy] = useState(false);
    const [campConsentError, setCampConsentError] = useState('');
    const { profile, loading, refreshing, uploading, error } = state;

    useEffect(() => {
        if (!isAuthenticated || !profile) return;
        let active = true;
        setHealthAlertsLoading(true);
        api.authGet<{ communicationsConsent?: boolean }>('/donors/me/consent')
            .then((res) => {
                if (active) setCampConsent(res.data?.communicationsConsent === true);
            })
            .catch(() => {});
        fetchDonorHealthAlerts()
            .then((res) => {
                if (!active) return;
                setHealthAlerts(res.alerts || []);
                setRestrictions(res.activeRestrictions || []);
            })
            .catch(() => {})
            .finally(() => {
                if (active) setHealthAlertsLoading(false);
            });
        return () => { active = false; };
    }, [isAuthenticated, profile?.id, refreshing]);

    const handleToggleAvailability = async (value: boolean) => {
        if (availabilityInFlight.current) return;
        availabilityInFlight.current = true;
        setAvailabilityBusy(true);
        setAvailabilityFailed(false);
        setAvailabilityFeedback(t('profile.updatingAvailability'));
        try {
            await state.toggleAvailability(value);
            setAvailabilityFeedback(t('profile.availabilitySaved'));
        } catch (error) {
            setAvailabilityFailed(true);
            setAvailabilityFeedback(error instanceof Error ? td(error.message) : t('profile.availabilityError'));
        } finally {
            availabilityInFlight.current = false;
            setAvailabilityBusy(false);
        }
    };

    const handleUpload = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ALLOWED_TYPES,
                copyToCacheDirectory: true,
                multiple: false,
            });
            if (result.canceled || !result.assets?.length) return;

            const asset = result.assets[0];
            const size = asset.size ?? 0;
            const mimeType = asset.mimeType ?? 'application/octet-stream';

            if (!ALLOWED_TYPES.includes(mimeType)) {
                Alert.alert(t('profile.unsupportedFileTitle'), t('profile.unsupportedFileBody'));
                return;
            }
            if (size > MAX_FILE_BYTES) {
                Alert.alert(t('profile.fileTooLargeTitle'), t('profile.fileTooLargeBody'));
                return;
            }

            await state.uploadDocument({ uri: asset.uri, name: asset.name, size, mimeType });
            Alert.alert(t('profile.docSubmittedTitle'), t('profile.docSubmittedBody'));
        } catch (e) {
            Alert.alert(t('profile.uploadFailedTitle'), e instanceof Error ? td(e.message) : t('profile.pleaseTryAgain'));
        }
    };

    const confirmSignOut = async () => {
        if (signOutInFlight.current) return;
        signOutInFlight.current = true;
        setSignOutBusy(true);
        setSignOutError('');
        try {
            await onSignOut();
        } catch {
            setSignOutError(t('profile.signOutError'));
        } finally {
            signOutInFlight.current = false;
            setSignOutBusy(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
            <View style={styles.titleRow}>
                <Text style={styles.title}>{t('profile.title')}</Text>
            </View>

            {!isAuthenticated && !profile && !loading ? (
                <View style={styles.center}>
                    <Ionicons name="person-circle-outline" size={64} color={colors.textMuted} style={{ marginBottom: 12 }} />
                    <Text style={styles.errorTitle}>{t('profile.signInPromptTitle')}</Text>
                    <Text style={styles.errorText}>{t('profile.signInPromptBody')}</Text>
                    {onSignIn && (
                        <Pressable style={styles.retry} onPress={onSignIn} accessibilityRole="button">
                            <Text style={styles.retryText}>{t('common.signIn')}</Text>
                        </Pressable>
                    )}
                </View>
            ) : loading && !profile ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : error && !profile ? (
                <View style={styles.center}>
                    <Text style={styles.errorTitle}>{t('profile.loadErrorTitle')}</Text>
                    <Text style={styles.errorText}>{td(error)}</Text>
                    <Pressable style={styles.retry} onPress={state.reload} accessibilityRole="button">
                        <Text style={styles.retryText}>{t('common.tryAgain')}</Text>
                    </Pressable>
                </View>
            ) : profile ? (
                <ScrollView
                    contentContainerStyle={styles.content}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={state.refresh} tintColor={colors.primary} />
                    }
                >
                    {error && <Text accessibilityRole="alert" style={styles.inlineError}>{td(error)}</Text>}
                    <ProfileHeaderCard profile={profile} onEdit={onEdit} />
                    <LanguagePreferenceSection />
                    <CurrentLocationPreference />

                    <View style={styles.section}>
                        <View style={styles.row}>
                            <View style={styles.flex}>
                                <Text style={styles.sectionTitle}>{t('profile.availabilityTitle')}</Text>
                                <Text style={styles.status}>{profile.isAvailable ? t('profile.availableToDonate') : t('profile.availabilityPaused')}</Text>
                                <Text style={styles.secondary}>{profile.isAvailable ? t('profile.receiveMatchedAlerts') : t('profile.alertsPaused')}</Text>
                            </View>
                            {availabilityBusy && <ActivityIndicator color={colors.primary} accessibilityLabel={t('profile.updatingAvailabilityA11y')} />}
                            <Switch value={profile.isAvailable} onValueChange={handleToggleAvailability} disabled={availabilityBusy}
                                {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : {})}
                                trackColor={{ false: '#C9CED3', true: colors.primary }} thumbColor="#FFFFFF"
                                accessibilityLabel={t('profile.availableToDonate')} accessibilityState={{ disabled: availabilityBusy, busy: availabilityBusy }} />
                        </View>
                        {!!availabilityFeedback && <Text accessibilityLiveRegion="polite" accessibilityRole={availabilityFailed ? 'alert' : undefined}
                            style={[styles.feedback, availabilityFailed && styles.inlineError]}>{availabilityFeedback}</Text>}
                    </View>

                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>{t('profile.donationRecordTitle')}</Text>
                        <View style={styles.statistics}>
                            <View style={styles.totalBlock}><Text style={styles.total}>{profile.totalDonations}</Text><Text style={styles.secondary}>{t('profile.totalDonations')}</Text></View>
                            <View style={styles.lastBlock}><Ionicons name="time-outline" size={20} color={colors.primary} />
                                <Text style={styles.label}>{t('profile.lastDonation')}</Text>
                                <Text style={styles.value}>{profile.lastDonationDate ? formatDate(profile.lastDonationDate, language) : t('profile.noDonationsYet')}</Text>
                                {!!profile.lastDonationPlace && <Text style={styles.secondary}>{profile.lastDonationPlace}</Text>}
                            </View>
                        </View>
                    </View>

                    <EligibilitySection nextEligibleDate={profile.nextEligibleDate} />

                    <View style={styles.section}>
                        <View style={styles.sectionHeading}>
                            <Text style={styles.sectionTitle}>{t('profile.healthAlertsTitle')}</Text>
                            <Ionicons name="medkit-outline" size={18} color={colors.primary} />
                        </View>
                        {restrictions.map((r) => (
                            <View key={r.id} style={{ backgroundColor: colors.dangerSoft, borderRadius: 10, padding: 10, marginBottom: 8 }}>
                                <Text style={[styles.label, { color: colors.danger }]}>
                                    {r.restriction_type === 'permanent_deferral' ? t('profile.permanentDeferral') : t('profile.temporaryDeferral')} · {r.organization_name}
                                </Text>
                                <Text style={styles.secondary}>{r.reason}{r.review_date ? t('profile.reviewDateSuffix', { date: formatDate(r.review_date, language) }) : ''}</Text>
                            </View>
                        ))}
                        {healthAlertsLoading && healthAlerts.length === 0 ? (
                            <Text style={styles.secondary}>{t('profile.loadingHealthAlerts')}</Text>
                        ) : healthAlerts.length === 0 ? (
                            <Text style={styles.secondary}>{t('profile.noHealthAlerts')}</Text>
                        ) : (
                            healthAlerts.map((item) => (
                                <Pressable
                                    key={item.id ?? item.created_at}
                                    accessibilityRole="button"
                                    accessibilityLabel={t('profile.openHealthAlertA11y', { subject: item.subject })}
                                    onPress={() => setSelectedAlert(item)}
                                    style={({ pressed }) => [styles.locationAction, { marginTop: 8 }, pressed && styles.pressed]}
                                >
                                    <View style={{ flex: 1, gap: 2 }}>
                                        <Text style={styles.value}>{item.subject}</Text>
                                        <Text style={styles.secondary}>
                                            {td(item.severity || 'Informational')} · {item.institution} · {formatDate(item.created_at, language)}
                                            {item.donation_date ? t('profile.donationDateSuffix', { date: formatDate(item.donation_date, language) }) : ''}
                                        </Text>
                                        <Text style={styles.caption}>
                                            {td(item.alert_status || 'Published')} · {td(item.acknowledgement_status || 'Unacknowledged')}
                                        </Text>
                                    </View>
                                    <Ionicons name="chevron-forward" size={18} color={colors.primary} />
                                </Pressable>
                            ))
                        )}
                    </View>

                    <View style={styles.section}>
                        <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>{t('profile.personalInfoTitle')}</Text>
                            <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={t('profile.editPersonalInfoA11y')}
                                style={({ pressed }) => [styles.editAction, pressed && styles.pressed]}>
                                <Ionicons name="create-outline" size={17} color={colors.primary} /><Text style={styles.actionText}>{t('profile.editProfile')}</Text>
                            </Pressable>
                        </View>
                        <InformationRow label={t('profile.fullName')} value={profile.fullName} />
                        <InformationRow label={t('profile.mobileNumber')} value={profile.phone || t('common.notProvided')} />
                        <InformationRow label={t('profile.district')} value={profile.district ? tDistrict(profile.district) : t('common.notProvided')} />
                    </View>

                    <VerificationSection profile={profile} uploading={uploading} onUpload={handleUpload} />

                    <View style={styles.section}>
                        <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>{t('profile.homeLocationTitle')}</Text><Ionicons name="lock-closed-outline" size={17} color={colors.textMuted} /></View>
                        <Text style={styles.value}>{profile.homeLocationConfirmedAt ? t('profile.savedHomeLocation') : t('profile.addHomeLocation')}</Text>
                        <Text style={styles.secondary}>{profile.homeLocationConfirmedAt ? profile.address : t('profile.chooseHomePinPrompt')}</Text>
                        <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={t('profile.editHomeLocation')}
                            style={({ pressed }) => [styles.locationAction, pressed && styles.pressed]}>
                            <Ionicons name="location-outline" size={19} color={colors.primary} /><Text style={styles.actionText}>{t('profile.editHomeLocation')}</Text>
                            <Ionicons name="chevron-forward" size={17} color={colors.primary} />
                        </Pressable>
                        <Text style={styles.caption}>{t('profile.homePrivacyCaption')}</Text>
                    </View>

                    <View style={styles.section}>
                        <View style={styles.sectionHeading}>
                            <Text style={styles.sectionTitle}>{t('profile.commPrefsTitle')}</Text>
                            <Ionicons name="megaphone-outline" size={18} color={colors.primary} />
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.value}>{t('profile.bloodCampAnnouncements')}</Text>
                                <Text style={styles.secondary}>
                                    {t('profile.bloodCampDesc')}
                                </Text>
                            </View>
                            <Switch
                                value={campConsent}
                                disabled={campConsentBusy}
                                accessibilityLabel={t('profile.bloodCampAnnouncements')}
                                onValueChange={async (nextValue) => {
                                    if (campConsentBusy) return;
                                    setCampConsentBusy(true);
                                    setCampConsentError('');
                                    try {
                                        await api.authPatch('/donors/me/consent', { communicationsConsent: nextValue });
                                        setCampConsent(nextValue);
                                    } catch (e) {
                                        setCampConsentError(
                                            e instanceof Error ? td(e.message) : t('profile.commPrefError'),
                                        );
                                    } finally {
                                        setCampConsentBusy(false);
                                    }
                                }}
                            />
                        </View>
                        {!!campConsentError && <Text style={styles.inlineError}>{campConsentError}</Text>}
                    </View>

                    <Pressable onPress={() => { setSignOutError(''); setSignOutVisible(true); }} style={styles.signOut} accessibilityRole="button" accessibilityLabel={t('common.signOut')}>
                        <Ionicons name="log-out-outline" size={20} color={colors.text} />
                        <Text style={styles.signOutText}>{t('common.signOut')}</Text>
                    </Pressable>

                    <Text style={styles.footer}>
                        {t('profile.pdpaFooter')}
                    </Text>
                </ScrollView>
            ) : null}
            <AppCenterModal
                visible={signOutVisible}
                onClose={() => { if (!signOutBusy) setSignOutVisible(false); }}
                busy={signOutBusy}
                dismissOnBackdropPress={!signOutBusy}
                accessibilityLabel={t('profile.signOutModalTitle')}
                cardStyle={styles.confirmCard}
            >
                <Text style={styles.sectionTitle} accessibilityRole="header">{t('profile.signOutModalTitle')}</Text>
                <Text style={styles.secondary}>{t('profile.signOutModalBody')}</Text>
                {!!signOutError && <Text accessibilityRole="alert" style={styles.inlineError}>{signOutError}</Text>}
                <Pressable accessibilityRole="button" accessibilityLabel={t('profile.confirmSignOutA11y')}
                    accessibilityState={{ disabled: signOutBusy, busy: signOutBusy }}
                    disabled={signOutBusy} onPress={confirmSignOut} style={styles.retry}>
                    <Text style={styles.retryText}>{signOutBusy ? t('profile.signingOut') : t('common.signOut')}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={t('profile.cancelSignOutA11y')} disabled={signOutBusy}
                    onPress={() => setSignOutVisible(false)} style={styles.signOut}>
                    <Text style={styles.signOutText}>{t('common.cancel')}</Text>
                </Pressable>
            </AppCenterModal>
            <DonorBottomNav
                activeTab="Profile"
                colors={colors}
                onSelect={(tab) => {
                    if (tab === 'Home') onBack();
                    else if (tab !== 'Profile') onNavigateTab(tab);
                }}
            />
            <HealthAlertDetailModal
                visible={selectedAlert !== null}
                alert={selectedAlert}
                onClose={() => setSelectedAlert(null)}
                onAcknowledged={(alertId, acknowledgedAt) => {
                    setHealthAlerts((prev) =>
                        prev.map((a) =>
                            a.id === alertId
                                ? { ...a, acknowledgement_status: 'Acknowledged', acknowledged_at: acknowledgedAt }
                                : a,
                        ),
                    );
                    setSelectedAlert((prev) =>
                        prev && prev.id === alertId
                            ? { ...prev, acknowledgement_status: 'Acknowledged', acknowledged_at: acknowledgedAt }
                            : prev,
                    );
                }}
            />
        </SafeAreaView>
    );
}

function InformationRow({ label, value }: { label: string; value: string }) {
    return <View style={styles.informationRow}><Text style={styles.label}>{label}</Text><Text selectable style={styles.value}>{value}</Text></View>;
}

function EligibilitySection({ nextEligibleDate }: { nextEligibleDate?: string }) {
    const { language, t } = useLanguage();
    const days = nextEligibleDate ? daysUntilCalendarDate(nextEligibleDate) : null;
    const known = days !== null;
    return <View style={styles.interval}>
        <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>{t('profile.recordedIntervalTitle')}</Text><Ionicons name="calendar-outline" size={20} color={colors.primary} /></View>
        <Text style={styles.intervalValue}>{!known ? t('profile.notRecorded') : days === 0 ? t('profile.intervalPassed') : t(days === 1 ? 'profile.inDaysOne' : 'profile.inDaysOther', { days })}</Text>
        {known && nextEligibleDate && <Text style={styles.secondary}>{t('profile.nextEligibleLine', { date: formatDate(nextEligibleDate, language) })}</Text>}
        <Text style={styles.caption}>{t('profile.eligibilityDisclaimer')}</Text>
    </View>;
}

const styles = StyleSheet.create({
    confirmBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: 24 },
    confirmCard: { width: '100%', maxWidth: 400, backgroundColor: colors.background, borderRadius: 16, padding: 24, gap: 12 },
    safe: { flex: 1, backgroundColor: colors.background },
    titleRow: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 18, width: '100%', maxWidth: 600, alignSelf: 'center' },
    title: { ...typography.pageTitle, color: colors.text },
    content: { paddingHorizontal: 20, paddingBottom: 32, width: '100%', maxWidth: 600, alignSelf: 'center' },
    section: { paddingVertical: 24, borderBottomWidth: 1, borderBottomColor: colors.border },
    sectionTitle: { ...typography.sectionHeading, color: colors.text },
    sectionHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, flex: { flex: 1 },
    status: { fontSize: 14, lineHeight: 21, fontWeight: '600', color: colors.primary, marginTop: 10 },
    secondary: { fontSize: 13, lineHeight: 21, color: colors.textMuted, marginTop: 4 },
    feedback: { fontSize: 13, lineHeight: 20, color: colors.success, marginTop: 10 },
    inlineError: { fontSize: 13, lineHeight: 20, color: colors.danger, marginBottom: 8 },
    statistics: { flexDirection: 'row', alignItems: 'center', marginTop: 20, gap: 20 },
    totalBlock: { flex: 1 }, total: { fontSize: 48, lineHeight: 56, fontWeight: '600', color: colors.primary },
    lastBlock: { flex: 1.4, borderLeftWidth: 1, borderLeftColor: colors.border, paddingLeft: 20, gap: 4 },
    label: { fontSize: 12, lineHeight: 18, color: colors.textMuted },
    value: { fontSize: 15, lineHeight: 23, fontWeight: '500', color: colors.text, flexShrink: 1 },
    informationRow: { paddingVertical: 10, gap: 4 },
    editAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6 },
    actionText: { fontSize: 14, lineHeight: 21, fontWeight: '600', color: colors.primary, flexShrink: 1 },
    pressed: { opacity: 0.65 },
    interval: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 20, marginTop: 24 },
    intervalValue: { fontSize: 22, lineHeight: 30, fontWeight: '600', color: colors.primary },
    caption: { fontSize: 12, lineHeight: 19, color: colors.textMuted, marginTop: 12 },
    locationAction: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingVertical: 12, minHeight: 48 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    errorTitle: { fontSize: 18, fontWeight: '600', color: colors.text, marginBottom: 6 },
    errorText: { fontSize: 14, lineHeight: 22, color: colors.textMuted, textAlign: 'center', marginBottom: 16 },
    retry: { backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 14 },
    retryText: { color: colors.onPrimary, fontWeight: '600' },
    signOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 52, marginTop: 24, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
    signOutText: { fontSize: 14, fontWeight: '600', color: colors.text },
    footer: { fontSize: 11, lineHeight: 18, color: colors.textMuted, textAlign: 'center', marginTop: 20 },
});
