import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ColorPalette } from '../theme';
import { profileColors as colors } from './profilePresentation';
import { DonorProfile, VerificationStatus } from '../types/profile';
import { formatFileSize, formatMonthYear, maskNic } from '../utils/format';
import { LanguageContextValue, useLanguage } from '../../i18n';

interface Props {
    profile: DonorProfile;
    uploading: boolean;
    onUpload: () => void;
}

export default function VerificationSection({ profile, uploading, onUpload }: Props) {
    const lang = useLanguage();
    const { t } = lang;
    const doc = profile.document;
    const needsAction =
        doc?.status === 'rejected' ||
        profile.bloodGroupVerification === 'none' ||
        profile.bloodGroupVerification === 'rejected';
    const uploadDisabled = uploading || doc?.status === 'pending';

    const bg = describeBloodGroup(profile, lang);

    const statusColor = (s: VerificationStatus) =>
        s === 'approved' ? colors.success : s === 'pending' ? colors.warning : colors.danger;
    const statusSoft = (s: VerificationStatus) =>
        s === 'approved' ? colors.successSoft : s === 'pending' ? colors.warningSoft : colors.dangerSoft;

    const hasNic = Boolean(profile.nicNumber && profile.nicNumber.trim().length > 0);

    return (
        <View style={styles.card}>
            <View style={styles.headerRow}>
                <Text style={styles.sectionTitle}>{t('verification.title')}</Text>
                {needsAction && (
                    <View style={styles.actionPill}>
                        <Text style={styles.actionPillText}>{t('verification.actionRequired')}</Text>
                    </View>
                )}
            </View>

            {/* Blood group verification */}
            <View style={styles.badgeRow}>
                <View style={[styles.badgeIcon, { backgroundColor: statusSoft(profile.bloodGroupVerification) }]}>
                    <Ionicons
                        name="shield-checkmark-outline"
                        size={22}
                        color={statusColor(profile.bloodGroupVerification)}
                    />
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={styles.badgeTitle}>{bg.title}</Text>
                    <Text style={styles.badgeSub}>{bg.subtitle}</Text>
                </View>
                {profile.bloodGroupVerification === 'approved' && (
                    <View style={styles.groupTag}>
                        <Text style={styles.groupTagText}>{profile.bloodGroup}</Text>
                    </View>
                )}
            </View>

            {/* NIC verification - hidden when nicNumber is empty */}
            {hasNic && (
                <View style={styles.badgeRow}>
                    <View style={[styles.badgeIcon, { backgroundColor: colors.infoSoft }]}>
                        <Ionicons name="id-card-outline" size={22} color={colors.info} />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.badgeTitle}>
                            {profile.nicVerified ? t('verification.nicVerified') : t('verification.nicNotVerified')}
                        </Text>
                        <Text style={styles.badgeSub}>{t('verification.nicMask', { nic: maskNic(profile.nicNumber) })}</Text>
                    </View>
                </View>
            )}

            {/* Latest uploaded document */}
            {doc && (
                <View
                    style={[
                        styles.docBox,
                        { backgroundColor: statusSoft(doc.status), borderColor: statusColor(doc.status) + '55' },
                    ]}
                >
                    <View style={styles.docRow}>
                        <View style={styles.docIcon}>
                            <Ionicons name="document-text-outline" size={22} color={statusColor(doc.status)} />
                        </View>
                        <View style={{ flex: 1, paddingRight: 8 }}>
                            <Text style={styles.docName} numberOfLines={1}>
                                {doc.fileName}
                            </Text>
                            <Text style={styles.docMeta}>
                                {formatFileSize(doc.sizeBytes)} • {docStatusText(doc.status, t)}
                            </Text>
                        </View>
                        <View style={[styles.docTag, { borderColor: statusColor(doc.status) + '55' }]}>
                            <Text style={[styles.docTagText, { color: statusColor(doc.status) }]}>
                                {doc.status === 'approved' ? t('verification.statusApproved') : doc.status === 'pending' ? t('verification.statusPending') : t('verification.statusRejected')}
                            </Text>
                        </View>
                    </View>

                    {doc.status === 'rejected' && (
                        <View style={styles.reasonBox}>
                            <View style={styles.reasonHeader}>
                                <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
                                <Text style={styles.reasonTitle}>{t('verification.docRejectedTitle')}</Text>
                            </View>
                            <Text style={styles.reasonText}>
                                {doc.rejectionReason ?? t('verification.docRejectedFallback')}
                            </Text>
                        </View>
                    )}
                </View>
            )}

            <Pressable
                onPress={onUpload}
                disabled={uploadDisabled}
                accessibilityRole="button"
                accessibilityLabel={t('verification.uploadA11y')}
                accessibilityState={{ disabled: uploadDisabled, busy: uploading }}
                style={({ pressed }) => [
                    styles.uploadButton,
                    (uploadDisabled || pressed) && { opacity: uploadDisabled ? 0.5 : 0.85 },
                ]}
            >
                {uploading ? (
                    <ActivityIndicator color={colors.onDark} />
                ) : (
                    <>
                        <Ionicons name="cloud-upload-outline" size={20} color={colors.onDark} />
                        <Text style={styles.uploadText}>
                            {doc?.status === 'pending' ? t('verification.docUnderReview') : doc ? t('verification.uploadNewDoc') : t('verification.uploadDoc')}
                        </Text>
                    </>
                )}
            </Pressable>
            <Text style={styles.helper}>{t('verification.uploadsUnavailableHelper')}</Text>
            {doc?.status === 'pending' && (
                <Text style={styles.helper}>{t('verification.pendingReviewHelper')}</Text>
            )}
        </View>
    );
}

function describeBloodGroup(p: DonorProfile, { language, t, td }: LanguageContextValue): { title: string; subtitle: string } {
    switch (p.bloodGroupVerification) {
        case 'approved':
            return {
                title: t('verification.bgConfirmedTitle', { group: p.bloodGroup }),
                subtitle: `${p.verifiedBy ? td(p.verifiedBy) : t('verification.administrator')}${p.verifiedAt ? ` • ${formatMonthYear(p.verifiedAt, language)}` : ''}`,
            };
        case 'pending':
            return { title: t('verification.bgPendingTitle', { group: p.bloodGroup }), subtitle: t('verification.bgPendingSub') };
        case 'rejected':
            return { title: t('verification.bgRejectedTitle'), subtitle: t('verification.bgRejectedSub') };
        default:
            return { title: t('verification.bgNoneTitle'), subtitle: t('verification.bgNoneSub') };
    }
}

function docStatusText(s: VerificationStatus, t: LanguageContextValue['t']): string {
    if (s === 'approved') return t('verification.docPassed');
    if (s === 'pending') return t('verification.docUnderReviewShort');
    return t('verification.docFailed');
}

const createStyles = (c: ColorPalette) =>
    StyleSheet.create({
        card: {
            paddingVertical: 24,
            borderBottomWidth: 1,
            borderBottomColor: c.border,
        },
        headerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
        sectionTitle: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: c.text },
        actionPill: { backgroundColor: c.primarySoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
        actionPillText: { color: c.primary, fontWeight: '500', fontSize: 12 },
        badgeRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
        badgeIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
        badgeTitle: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: c.text },
        badgeSub: { fontSize: 12, lineHeight: 18, color: c.textMuted, marginTop: 3 },
        groupTag: {
            borderWidth: 1,
            borderColor: c.success,
            backgroundColor: c.successSoft,
            borderRadius: 8,
            paddingHorizontal: 8,
            paddingVertical: 3,
        },
        groupTagText: { color: c.success, fontWeight: '700', fontSize: 13 },
        docBox: { borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 4, marginBottom: 16 },
        docRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
        docIcon: {
            width: 44,
            height: 44,
            borderRadius: 12,
            backgroundColor: c.card,
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 12,
        },
        docName: { fontSize: 13, lineHeight: 19, fontWeight: '600', color: c.text },
        docMeta: { fontSize: 12, color: c.textMuted, marginTop: 2 },
        docTag: { backgroundColor: c.card, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
        docTagText: { fontWeight: '700', fontSize: 13 },
        reasonBox: { backgroundColor: c.card, borderRadius: 12, padding: 12, marginTop: 12 },
        reasonHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
        reasonTitle: { color: c.danger, fontWeight: '600', fontSize: 13, lineHeight: 19, flexShrink: 1 },
        reasonText: { color: c.textMuted, fontSize: 12, lineHeight: 19 },
        uploadButton: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            backgroundColor: c.dark,
            borderRadius: 12,
            minHeight: 52,
            paddingVertical: 12,
            paddingHorizontal: 12,
            marginTop: 4,
        },
        uploadText: { color: c.onDark, fontWeight: '600', fontSize: 13, lineHeight: 19, flexShrink: 1, textAlign: 'center' },
        helper: { color: c.textMuted, fontSize: 12, lineHeight: 19, marginTop: 10 },
    });

const styles = createStyles(colors);
