import { Ionicons } from '@expo/vector-icons';
import { CurrentLocationPreference } from '../../location/CurrentLocationContext';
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
    const { profile, loading, refreshing, uploading, error } = state;

    useEffect(() => {
        if (!isAuthenticated || !profile) return;
        let active = true;
        setHealthAlertsLoading(true);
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
        setAvailabilityFeedback('Updating availability...');
        try {
            await state.toggleAvailability(value);
            setAvailabilityFeedback('Availability saved.');
        } catch (error) {
            setAvailabilityFailed(true);
            setAvailabilityFeedback(error instanceof Error ? error.message : 'Could not update availability. Please try again.');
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
                Alert.alert('Unsupported file', 'Please upload a PDF, JPG or PNG file.');
                return;
            }
            if (size > MAX_FILE_BYTES) {
                Alert.alert('File too large', 'The document must be 5 MB or smaller.');
                return;
            }

            await state.uploadDocument({ uri: asset.uri, name: asset.name, size, mimeType });
            Alert.alert('Document submitted', 'An administrator will review it shortly.');
        } catch (e) {
            Alert.alert('Upload failed', e instanceof Error ? e.message : 'Please try again.');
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
            setSignOutError('Could not sign out. Please try again.');
        } finally {
            signOutInFlight.current = false;
            setSignOutBusy(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
            <View style={styles.titleRow}>
                <Text style={styles.title}>Profile</Text>
            </View>

            {!isAuthenticated && !profile && !loading ? (
                <View style={styles.center}>
                    <Ionicons name="person-circle-outline" size={64} color={colors.textMuted} style={{ marginBottom: 12 }} />
                    <Text style={styles.errorTitle}>Please sign in to view your profile</Text>
                    <Text style={styles.errorText}>Sign in to view your real donation credentials, verification badges, and status.</Text>
                    {onSignIn && (
                        <Pressable style={styles.retry} onPress={onSignIn} accessibilityRole="button">
                            <Text style={styles.retryText}>Sign in</Text>
                        </Pressable>
                    )}
                </View>
            ) : loading && !profile ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : error && !profile ? (
                <View style={styles.center}>
                    <Text style={styles.errorTitle}>Could not load your profile</Text>
                    <Text style={styles.errorText}>{error}</Text>
                    <Pressable style={styles.retry} onPress={state.reload} accessibilityRole="button">
                        <Text style={styles.retryText}>Try again</Text>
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
                    {error && <Text accessibilityRole="alert" style={styles.inlineError}>{error}</Text>}
                    <ProfileHeaderCard profile={profile} onEdit={onEdit} />
                    <CurrentLocationPreference />

                    <View style={styles.section}>
                        <View style={styles.row}>
                            <View style={styles.flex}>
                                <Text style={styles.sectionTitle}>Donation availability</Text>
                                <Text style={styles.status}>{profile.isAvailable ? 'Available to donate' : 'Availability paused'}</Text>
                                <Text style={styles.secondary}>{profile.isAvailable ? 'Receive matched emergency requests' : 'Emergency request alerts are paused'}</Text>
                            </View>
                            {availabilityBusy && <ActivityIndicator color={colors.primary} accessibilityLabel="Updating availability" />}
                            <Switch value={profile.isAvailable} onValueChange={handleToggleAvailability} disabled={availabilityBusy}
                                {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : {})}
                                trackColor={{ false: '#C9CED3', true: colors.primary }} thumbColor="#FFFFFF"
                                accessibilityLabel="Available to donate" accessibilityState={{ disabled: availabilityBusy, busy: availabilityBusy }} />
                        </View>
                        {!!availabilityFeedback && <Text accessibilityLiveRegion="polite" accessibilityRole={availabilityFailed ? 'alert' : undefined}
                            style={[styles.feedback, availabilityFailed && styles.inlineError]}>{availabilityFeedback}</Text>}
                    </View>

                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Donation record</Text>
                        <View style={styles.statistics}>
                            <View style={styles.totalBlock}><Text style={styles.total}>{profile.totalDonations}</Text><Text style={styles.secondary}>Total donations</Text></View>
                            <View style={styles.lastBlock}><Ionicons name="time-outline" size={20} color={colors.primary} />
                                <Text style={styles.label}>Last donation</Text>
                                <Text style={styles.value}>{profile.lastDonationDate ? formatDate(profile.lastDonationDate) : 'No donations yet'}</Text>
                                {!!profile.lastDonationPlace && <Text style={styles.secondary}>{profile.lastDonationPlace}</Text>}
                            </View>
                        </View>
                    </View>

                    <EligibilitySection nextEligibleDate={profile.nextEligibleDate} />

                    <View style={styles.section}>
                        <View style={styles.sectionHeading}>
                            <Text style={styles.sectionTitle}>Health alerts &amp; follow-up</Text>
                            <Ionicons name="medkit-outline" size={18} color={colors.primary} />
                        </View>
                        {restrictions.map((r) => (
                            <View key={r.id} style={{ backgroundColor: colors.dangerSoft, borderRadius: 10, padding: 10, marginBottom: 8 }}>
                                <Text style={[styles.label, { color: colors.danger }]}>
                                    {r.restriction_type === 'permanent_deferral' ? 'Permanent donation deferral' : 'Temporary donation deferral'} · {r.organization_name}
                                </Text>
                                <Text style={styles.secondary}>{r.reason}{r.review_date ? ` (Review: ${formatDate(r.review_date)})` : ''}</Text>
                            </View>
                        ))}
                        {healthAlertsLoading && healthAlerts.length === 0 ? (
                            <Text style={styles.secondary}>Loading health alerts...</Text>
                        ) : healthAlerts.length === 0 ? (
                            <Text style={styles.secondary}>No confidential health alerts have been issued to your account.</Text>
                        ) : (
                            healthAlerts.map((item) => (
                                <Pressable
                                    key={item.id ?? item.created_at}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Open health alert: ${item.subject}`}
                                    onPress={() => setSelectedAlert(item)}
                                    style={({ pressed }) => [styles.locationAction, { marginTop: 8 }, pressed && styles.pressed]}
                                >
                                    <View style={{ flex: 1, gap: 2 }}>
                                        <Text style={styles.value}>{item.subject}</Text>
                                        <Text style={styles.secondary}>
                                            {item.severity || 'Informational'} · {item.institution} · {formatDate(item.created_at)}
                                            {item.donation_date ? ` · Donation ${formatDate(item.donation_date)}` : ''}
                                        </Text>
                                        <Text style={styles.caption}>
                                            {item.alert_status || 'Published'} · {item.acknowledgement_status || 'Unacknowledged'}
                                        </Text>
                                    </View>
                                    <Ionicons name="chevron-forward" size={18} color={colors.primary} />
                                </Pressable>
                            ))
                        )}
                    </View>

                    <View style={styles.section}>
                        <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>Personal information</Text>
                            <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel="Edit personal information"
                                style={({ pressed }) => [styles.editAction, pressed && styles.pressed]}>
                                <Ionicons name="create-outline" size={17} color={colors.primary} /><Text style={styles.actionText}>Edit profile</Text>
                            </Pressable>
                        </View>
                        <InformationRow label="Full name" value={profile.fullName} />
                        <InformationRow label="Mobile number" value={profile.phone || 'Not provided'} />
                        <InformationRow label="District" value={profile.district || 'Not provided'} />
                    </View>

                    <VerificationSection profile={profile} uploading={uploading} onUpload={handleUpload} />

                    <View style={styles.section}>
                        <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>Home location</Text><Ionicons name="lock-closed-outline" size={17} color={colors.textMuted} /></View>
                        <Text style={styles.value}>{profile.homeLocationConfirmedAt ? 'Saved home location' : 'Add home location'}</Text>
                        <Text style={styles.secondary}>{profile.homeLocationConfirmedAt ? profile.address : 'Choose your home pin for nearby blood requests.'}</Text>
                        <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel="Edit home location"
                            style={({ pressed }) => [styles.locationAction, pressed && styles.pressed]}>
                            <Ionicons name="location-outline" size={19} color={colors.primary} /><Text style={styles.actionText}>Edit home location</Text>
                            <Ionicons name="chevron-forward" size={17} color={colors.primary} />
                        </Pressable>
                        <Text style={styles.caption}>Private to your account. Used to match nearby requests.</Text>
                    </View>

                    <Pressable onPress={() => { setSignOutError(''); setSignOutVisible(true); }} style={styles.signOut} accessibilityRole="button" accessibilityLabel="Sign out">
                        <Ionicons name="log-out-outline" size={20} color={colors.text} />
                        <Text style={styles.signOutText}>Sign out</Text>
                    </Pressable>

                    <Text style={styles.footer}>
                        BloodLink v1.0 | Protected under the Personal Data Protection Act No. 9 of 2022
                    </Text>
                </ScrollView>
            ) : null}
            <AppCenterModal
                visible={signOutVisible}
                onClose={() => { if (!signOutBusy) setSignOutVisible(false); }}
                busy={signOutBusy}
                dismissOnBackdropPress={!signOutBusy}
                accessibilityLabel="Sign out of BloodLink?"
                cardStyle={styles.confirmCard}
            >
                <Text style={styles.sectionTitle} accessibilityRole="header">Sign out of BloodLink?</Text>
                <Text style={styles.secondary}>You can sign in again whenever you need.</Text>
                {!!signOutError && <Text accessibilityRole="alert" style={styles.inlineError}>{signOutError}</Text>}
                <Pressable accessibilityRole="button" accessibilityLabel="Confirm sign out"
                    accessibilityState={{ disabled: signOutBusy, busy: signOutBusy }}
                    disabled={signOutBusy} onPress={confirmSignOut} style={styles.retry}>
                    <Text style={styles.retryText}>{signOutBusy ? 'Signing out...' : 'Sign out'}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Cancel sign out" disabled={signOutBusy}
                    onPress={() => setSignOutVisible(false)} style={styles.signOut}>
                    <Text style={styles.signOutText}>Cancel</Text>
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
    const days = nextEligibleDate ? daysUntilCalendarDate(nextEligibleDate) : null;
    const known = days !== null;
    return <View style={styles.interval}>
        <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>Recorded interval</Text><Ionicons name="calendar-outline" size={20} color={colors.primary} /></View>
        <Text style={styles.intervalValue}>{!known ? 'Not recorded' : days === 0 ? 'Interval passed' : `In ${days} day${days === 1 ? '' : 's'}`}</Text>
        {known && nextEligibleDate && <Text style={styles.secondary}>Next eligible date: {formatDate(nextEligibleDate)}</Text>}
        <Text style={styles.caption}>Eligibility reminders are informational only. Final donation eligibility is determined by qualified blood-bank personnel.</Text>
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
