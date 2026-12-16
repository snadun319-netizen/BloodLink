// src/history/screens/HistoryScreen.tsx
import { Ionicons } from '@expo/vector-icons';
import { typography } from '../../theme/tokens';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Linking,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DonorBottomNav, { DonorTab } from '../../components/DonorBottomNav';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../i18n';
import { historyColors as colors } from '../components/historyPresentation';
import { getInitials } from '../../profile/utils/format';
import { CertificateModal, DonationCard, ImpactCard } from '../components';
import { HistoryState } from '../hooks/useDonationHistory';
import { USE_MOCK, fetchDonorRecordUrl } from '../services/historyService';
import { DonationRecord } from '../types/history';

interface Props {
    state: HistoryState;
    onBack?: () => void;
    onNavigateTab?: (tab: DonorTab) => void;
    onNavigateToProfile?: () => void;
}

async function openUrl(url: string, onError?: (message: string) => void) {
    try {
        await Linking.openURL(url);
    } catch {
        onError?.('Could not open the document. Please try again.');
        Alert.alert('Could not open the link', 'Please try again later.');
    }
}

export default function HistoryScreen({ state, onBack, onNavigateTab, onNavigateToProfile }: Props) {
    const { user } = useAuth();
    const { t, td } = useLanguage();
    const { data, loading, refreshing, error } = state;
    const [documentError, setDocumentError] = useState('');
    const [downloading, setDownloading] = useState(false);
    const [certificateRecord, setCertificateRecord] = useState<DonationRecord | null>(null);

    const initials = user?.fullName?.trim() ? getInitials(user.fullName) : null;

    const handleViewCertificate = (record: DonationRecord) => {
        setDocumentError('');
        // An official certificate link from the backend takes priority.
        if (record.certificateUrl) {
            openUrl(record.certificateUrl, setDocumentError);
            return;
        }
        setCertificateRecord(record);
    };

    const handleDownloadRecord = async () => {
        if (downloading) return;
        setDocumentError('');
        setDownloading(true);
        try {
            const url = await fetchDonorRecordUrl();
            if (!url) {
                setDocumentError(t('history.notAvailableBody'));
                Alert.alert(t('history.notAvailableAlertTitle'), t('history.notAvailableBody'));
                return;
            }
            try {
                await Linking.openURL(url);
            } catch {
                setDocumentError(t('history.openDocError'));
                Alert.alert(t('history.openLinkAlertTitle'), t('history.openLinkAlertBody'));
            }
        } catch (e) {
            setDocumentError(e instanceof Error ? td(e.message) : t('history.downloadFailedBody'));
            Alert.alert(t('history.downloadFailedTitle'), e instanceof Error ? td(e.message) : t('profile.pleaseTryAgain'));
        } finally {
            setDownloading(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
            <View style={styles.titleRow}>
                <View style={styles.titleText}><Text style={styles.title} accessibilityRole="header">{t('history.title')}</Text><Text style={styles.subtitle}>{t('history.subtitle')}</Text></View>
                <TouchableOpacity
                    style={styles.avatar}
                    accessibilityRole="button"
                    accessibilityLabel={t('home.openProfileA11y')}
                    activeOpacity={0.8}
                    onPress={() => {
                        if (onNavigateToProfile) {
                            onNavigateToProfile();
                        } else if (onNavigateTab) {
                            onNavigateTab('Profile');
                        }
                    }}
                >
                    {initials ? (
                        <Text style={styles.avatarText} maxFontSizeMultiplier={1.2}>
                            {initials}
                        </Text>
                    ) : (
                        <Ionicons name="person" size={20} color={colors.onPrimary} />
                    )}
                </TouchableOpacity>
            </View>

            {loading && !data ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('history.loadingA11y')} /><Text style={styles.loadingText}>{t('history.loading')}</Text>
                </View>
            ) : error && !data ? (
                <View style={styles.center}>
                    <Ionicons name="cloud-offline-outline" size={32} color={colors.primary} style={{ marginBottom: 16 }} />
                    <Text style={styles.errorTitle} accessibilityRole="alert">{t('history.errorTitle')}</Text>
                    <Text style={styles.errorText} maxFontSizeMultiplier={1.2}>{td(error)}</Text>
                    <Pressable style={styles.retry} onPress={state.reload} accessibilityRole="button">
                        <Text style={styles.retryText} maxFontSizeMultiplier={1.2}>{t('common.tryAgain')}</Text>
                    </Pressable>
                </View>
            ) : data ? (
                <ScrollView
                    contentContainerStyle={styles.content}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={state.refresh} tintColor={colors.primary} />
                    }
                >
                    {!!error && <View style={styles.refreshError}><Text accessibilityRole="alert" style={styles.errorText}>{td(error)}</Text><Pressable onPress={state.reload} accessibilityRole="button" style={styles.retry}><Text style={styles.retryText}>{t('common.tryAgain')}</Text></Pressable></View>}
                    <ImpactCard summary={data.summary} />

                    <View style={styles.logHeader}>
                        <Text style={styles.logTitle} maxFontSizeMultiplier={1.2}>{t('history.recordsHeading')}</Text>
                        <Text style={styles.logCount} maxFontSizeMultiplier={1.2}>{t('history.recordedCount', { count: data.records.length })}</Text>
                    </View>

                    {data.records.length > 0 && <Text style={styles.sortLabel}>{t('history.newestFirst')}</Text>}
                    {data.records.length === 0 ? (
                        <View style={styles.empty}>
                            <View style={styles.emptyIcon}><Ionicons name="water-outline" size={28} color={colors.primary} /></View>
                            <Text style={styles.emptyTitle} maxFontSizeMultiplier={1.2}>{t('history.emptyTitle')}</Text>
                            <Text style={styles.emptyText} maxFontSizeMultiplier={1.2}>
                                {t('history.emptyBody')}
                            </Text>
                        </View>
                    ) : (
                        data.records.map((record, index) => (
                            <DonationCard key={record.id} record={record} isLast={index === data.records.length - 1} onViewCertificate={handleViewCertificate} />
                        ))
                    )}

                    {!!documentError && <Text accessibilityRole="alert" style={styles.documentError}>{documentError}</Text>}
                    <Pressable
                        onPress={handleDownloadRecord}
                        disabled={downloading}
                        style={[styles.downloadButton, downloading && { opacity: 0.6 }]}
                        accessibilityRole="button"
                        accessibilityLabel={t('history.downloadA11y')}
                        accessibilityState={{ disabled: downloading, busy: downloading }}
                    >
                        {downloading ? (
                            <><ActivityIndicator color={colors.primary} /><Text accessibilityLiveRegion="polite" style={styles.downloadText}>{t('history.preparingRecord')}</Text></>
                        ) : (
                            <>
                                <Ionicons name="document-text-outline" size={20} color={colors.primary} />
                                <Text style={styles.downloadText} maxFontSizeMultiplier={1.2}>
                                    {t('history.downloadRecordBtn')}
                                </Text>
                            </>
                        )}
                    </Pressable>
                </ScrollView>
            ) : null}

            <CertificateModal
                visible={certificateRecord !== null}
                record={certificateRecord}
                donorName={user?.fullName}
                bloodGroup={data?.summary.bloodGroup}
                isMock={USE_MOCK}
                onClose={() => setCertificateRecord(null)}
            />

            <DonorBottomNav
                activeTab="History"
                onSelect={(tab) => {
                    if (tab === 'Home') {
                        if (onBack) onBack();
                        else if (onNavigateTab) onNavigateTab('Home');
                    } else if (tab !== 'History') {
                        if (onNavigateTab) onNavigateTab(tab);
                    }
                }}
                colors={{
                    card: colors.card,
                    border: colors.border,
                    textMuted: colors.textMuted,
                    primary: colors.primary,
                    primarySoft: colors.primarySoft,
                }}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 22, width: '100%', maxWidth: 640, alignSelf: 'center' },
    titleText: { flex: 1, minWidth: 0 },
    title: { ...typography.pageTitle, color: colors.text },
    subtitle: { ...typography.supporting, color: colors.textMuted, marginTop: 4 },
    avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
    avatarText: { ...typography.label, color: colors.onPrimary },
    content: { paddingHorizontal: 20, paddingBottom: 32, width: '100%', maxWidth: 640, alignSelf: 'center', flexGrow: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    loadingText: { fontSize: 14, lineHeight: 22, color: colors.textMuted, marginTop: 16 },
    errorTitle: { fontSize: 18, fontWeight: '600', color: colors.text, marginBottom: 6, textAlign: 'center' },
    errorText: { fontSize: 14, lineHeight: 22, color: colors.textMuted, textAlign: 'center', marginBottom: 16 },
    retry: { backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 14 },
    retryText: { color: colors.onPrimary, fontWeight: '600' },
    refreshError: { padding: 16, alignItems: 'center', marginBottom: 16 },
    logHeader: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center', marginTop: 30 },
    logTitle: { ...typography.sectionHeading, color: colors.text },
    logCount: { ...typography.timestamp, color: colors.textMuted },
    sortLabel: { ...typography.timestamp, color: colors.textMuted, marginTop: 5, marginBottom: 24 },
    empty: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 40, gap: 10 },
    emptyIcon: { backgroundColor: colors.primarySoft, width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
    emptyTitle: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: colors.text, textAlign: 'center' },
    emptyText: { fontSize: 14, lineHeight: 22, color: colors.textMuted, textAlign: 'center' },
    documentError: { color: colors.danger, fontSize: 13, lineHeight: 21, marginBottom: 12 },
    downloadButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, minHeight: 52, padding: 14, marginTop: 10 },
    downloadText: { fontSize: 14, lineHeight: 21, fontWeight: '600', color: colors.primary, flexShrink: 1 },
});
