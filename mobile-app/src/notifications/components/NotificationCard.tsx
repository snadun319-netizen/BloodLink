// src/notifications/components/NotificationCard.tsx
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ColorPalette } from '../../profile/theme';
import { notificationColors as colors } from './notificationPresentation';
import { AppNotification } from '../types/notifications';
import { KIND_CONFIG } from '../utils/kindConfig';
import { timeAgo } from '../utils/timeAgo';

interface Props {
    notification: AppNotification;
    onPress: (n: AppNotification) => void;
    onViewRequest: (n: AppNotification) => void;
    onOpenLabPdf: (n: AppNotification) => void;
    onOpenDoctorNote: (n: AppNotification) => void;
    onViewGuidelines: (n: AppNotification) => void;
    onShareHonor: (n: AppNotification) => void;
    onClear: (n: AppNotification) => void;
    clearing?: boolean;
}

export default function NotificationCard({
    notification: n,
    onPress,
    onViewRequest,
    onOpenLabPdf,
    onOpenDoctorNote,
    onViewGuidelines,
    onShareHonor,
    onClear,
    clearing,
}: Props) {

    const cfg = KIND_CONFIG[n.kind] || KIND_CONFIG.profile_synced;

    const icons = { critical_need: 'alert-circle-outline', lab_result: 'document-text-outline', health_advisory: 'heart-outline', community_impact: 'ribbon-outline', profile_synced: 'sync-outline' } as const;
    const iconBg = n.kind === 'critical_need' ? colors.dangerSoft : cfg.tone === 'primary' ? colors.primarySoft : colors.infoSoft;
    const iconColor = n.kind === 'critical_need' ? colors.danger : cfg.tone === 'primary' ? colors.primary : cfg.tone === 'info' ? colors.text : colors.textMuted;

    return (
        <Pressable
            onPress={() => onPress(n)}
            style={({ pressed }) => [styles.card, !n.isRead && styles.unreadCard, pressed && { backgroundColor: colors.primarySoft }]}
            accessibilityRole="button"
            accessibilityLabel={`${n.isRead ? '' : 'Unread. '}${n.title}`}
        >
            {/* Header: icon + label/time + title + subtitle */}
            <View style={styles.headerRow}>
                <View style={[styles.iconCircle, { backgroundColor: iconBg }]}>
                    <Ionicons name={icons[n.kind] || 'notifications-outline'} size={20} color={iconColor} />
                </View>

                <View style={styles.headerText}>
                    {!n.isRead && <Text style={styles.unreadLabel}>Unread</Text>}
                    <View style={styles.labelRow}>
                        {cfg.label ? (
                            cfg.labelStyle === 'pill' ? (
                                <View style={styles.pill}>
                                    <Ionicons name="checkmark-circle-outline" size={14} color={colors.primary} />
                                    <Text style={styles.pillText} maxFontSizeMultiplier={1.2}>{cfg.label}</Text>
                                </View>
                            ) : (
                                <View style={styles.dotLabel}>
                                    {!n.isRead && <View style={styles.dot} />}
                                    <Text style={styles.labelText} maxFontSizeMultiplier={1.2}>{cfg.label}</Text>
                                </View>
                            )
                        ) : (
                            <View />
                        )}
                        <Text style={styles.time} maxFontSizeMultiplier={1.2}>{timeAgo(n.createdAt)}</Text>
                    </View>

                    <Text style={[styles.title, !n.isRead && styles.unreadTitle]} numberOfLines={2} maxFontSizeMultiplier={1.2}>
                        {n.title}
                    </Text>
                    {n.subtitle ? (
                        <Text style={styles.subtitle} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                            {n.subtitle}
                        </Text>
                    ) : null}
                </View>
                <Pressable onPress={event=>{event.stopPropagation();onClear(n);}} disabled={clearing} hitSlop={6}
                    style={styles.clearButton} accessibilityRole="button" accessibilityLabel={`Clear notification: ${n.title}`}>
                    <Ionicons name="close" size={18} color={colors.textMuted}/>
                </Pressable>
            </View>

            {/* Body */}
            {n.kind === 'community_impact' ? (
                n.body ? <Text style={styles.bodyBold} maxFontSizeMultiplier={1.2}>{n.body}</Text> : null
            ) : n.body ? (
                <Text style={styles.body} maxFontSizeMultiplier={1.2}>{n.body}</Text>
            ) : null}

            {/* Critical need footer */}
            {n.kind === 'critical_need' && (
                <View style={styles.footerRow}>
                    <View style={styles.distance}>
                        <Ionicons name="location-outline" size={18} color={colors.textMuted} />
                        <Text style={styles.distanceText} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                            {n.distanceKm !== undefined ? `${n.distanceKm} km away` : 'Nearby'}
                            {n.location ? ` · ${n.location}` : ''}
                        </Text>
                    </View>
                    <Pressable
                        onPress={() => onViewRequest(n)}
                        style={styles.primaryButton}
                        accessibilityRole="button"
                        accessibilityLabel="View request"
                    >
                        <Text style={styles.primaryButtonText} maxFontSizeMultiplier={1.2}>View request</Text>
                        <Ionicons name="chevron-forward" size={16} color={colors.onPrimary} />
                    </Pressable>
                </View>
            )}

            {/* Lab result details */}
            {n.kind === 'lab_result' && n.labReport && (
                <>
                    <View style={styles.infoBox}>
                        <View style={styles.infoTitleRow}>
                            <Ionicons
                                name={n.labReport.allClear ? 'checkmark-circle' : 'alert-circle'}
                                size={18}
                                color={colors.primary}
                            />
                            <Text style={styles.infoTitle} maxFontSizeMultiplier={1.2}>
                                {n.labReport.allClear ? 'All Clinical Markers Clear' : 'Review Required'}
                            </Text>
                        </View>
                        <Text style={styles.marker} maxFontSizeMultiplier={1.2}>
                            Hemoglobin: <Text style={styles.markerValue} maxFontSizeMultiplier={1.2}>{n.labReport.hemoglobin}</Text>
                        </Text>
                        <Text style={styles.marker} maxFontSizeMultiplier={1.2}>
                            HIV / HBV / HCV: <Text style={styles.markerValue} maxFontSizeMultiplier={1.2}>{n.labReport.infectiousDiseases}</Text>
                        </Text>
                        <Text style={styles.marker} maxFontSizeMultiplier={1.2}>
                            Volume: <Text style={styles.markerValue} maxFontSizeMultiplier={1.2}>{n.labReport.volumeMl} mL</Text>
                        </Text>
                    </View>

                    <View style={styles.infoBox}>
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                            <Ionicons name="chatbox-ellipses-outline" size={22} color={colors.primary} />
                            <Text style={styles.quote} maxFontSizeMultiplier={1.2}>“{n.labReport.doctorMessage}”</Text>
                        </View>
                    </View>

                    <View style={styles.buttonRow}>
                        <Pressable
                            onPress={() => onOpenLabPdf(n)}
                            style={styles.secondaryButton}
                            accessibilityRole="button"
                            accessibilityLabel="Open lab PDF"
                        >
                            <Ionicons name="document-outline" size={20} color={colors.text} />
                            <Text style={styles.secondaryButtonText} maxFontSizeMultiplier={1.2}>Lab PDF</Text>
                        </Pressable>
                        <Pressable
                            onPress={() => onOpenDoctorNote(n)}
                            style={styles.primaryButtonWide}
                            accessibilityRole="button"
                            accessibilityLabel="Open doctor note"
                        >
                            <Ionicons name="clipboard-outline" size={20} color={colors.onPrimary} />
                            <Text style={styles.primaryButtonText} maxFontSizeMultiplier={1.2}>Doctor Note</Text>
                        </Pressable>
                    </View>
                </>
            )}

            {/* Health advisory footer */}
            {n.kind === 'health_advisory' && n.eligibleInDays !== undefined && (
                <View style={styles.footerRow}>
                    <View style={styles.distance}>
                        <Ionicons name="calendar-outline" size={18} color={colors.primary} />
                        <Text style={styles.eligibleText} maxFontSizeMultiplier={1.2}>
                            Eligible in: {n.eligibleInDays ?? 0} Day{n.eligibleInDays === 1 ? '' : 's'}
                        </Text>
                    </View>
                    <Pressable
                        onPress={() => onViewGuidelines(n)}
                        style={styles.linkButton}
                        accessibilityRole="button"
                        accessibilityLabel="View guidelines"
                    >
                        <Text style={styles.linkText} maxFontSizeMultiplier={1.2}>View guidelines</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.primary} />
                    </Pressable>
                </View>
            )}

            {/* Community honor */}
            {n.kind === 'community_impact' && n.honor && (
                <View style={styles.honorBox}>
                    <View style={styles.honorIcon}>
                        <Ionicons name="shield-checkmark-outline" size={22} color={colors.onPrimary} />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.honorTitle} maxFontSizeMultiplier={1.2}>{n.honor.title}</Text>
                        <Text style={styles.honorSub} maxFontSizeMultiplier={1.2}>Verified by {n.honor.verifiedBy}</Text>
                    </View>
                    <Pressable
                        onPress={() => onShareHonor(n)}
                        style={styles.shareButton}
                        accessibilityRole="button"
                        accessibilityLabel="Share your honor"
                    >
                        <Text style={styles.shareText} maxFontSizeMultiplier={1.2}>Share</Text>
                    </Pressable>
                </View>
            )}
        </Pressable>
    );
}

const createStyles = (c: ColorPalette) =>
    StyleSheet.create({
        card: {
            backgroundColor: c.card,
            borderBottomWidth: 1,
            borderBottomColor: c.border,
            paddingHorizontal: 16,
            paddingVertical: 20,
        },
        unreadCard: { backgroundColor: '#FCF8FA' },
        unreadLabel: { fontSize: 11, lineHeight: 16, fontWeight: '600', color: c.primary, marginBottom: 4 },
        unreadTitle: { fontWeight: '600' },
        headerRow: { flexDirection: 'row', marginBottom: 12 },
        clearButton: { width:44,height:44,alignItems:'center',justifyContent:'center',marginLeft:2,borderRadius:18 },
        iconCircle: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
        headerText: { flex: 1, marginLeft: 10 },
        labelRow: { flexDirection: 'row', flexWrap:'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, gap: 8 },
        dotLabel: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
        dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary },
        labelText: { flexShrink: 1, fontSize: 12, fontWeight: '700', color: c.primary },
        pill: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: c.infoSoft,
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 4,
        },
        pillText: { fontSize: 12, fontWeight: '700', color: c.primary },
        time: { fontSize: 12, color: c.textMuted, fontWeight: '500' },
        title: { fontSize: 16, lineHeight: 23, fontWeight: '500', color: c.text },
        subtitle: { fontSize: 13, fontWeight: '500', color: c.textMuted, marginTop: 2 },
        body: { fontSize: 14, lineHeight: 21, color: c.textMuted },
        bodyBold: { fontSize: 14, lineHeight: 21, color: c.text, fontWeight: '600' },
        footerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, gap: 10 },
        distance: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
        distanceText: { fontSize: 13, color: c.textMuted, fontWeight: '500', flexShrink: 1 },
        eligibleText: { fontSize: 13, color: c.primary, fontWeight: '700' },
        primaryButton: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: c.primary,
            borderRadius: 12,
            paddingHorizontal: 18,
            paddingVertical: 12,
        },
        primaryButtonText: { color: c.onPrimary, fontWeight: '700', fontSize: 14 },
        linkButton: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
        linkText: { color: c.primary, fontWeight: '700', fontSize: 13.5 },
        infoBox: { backgroundColor: c.infoSoft, borderRadius: 12, padding: 14, marginTop: 4, marginBottom: 12 },
        infoTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
        infoTitle: { fontSize: 14, fontWeight: '700', color: c.text },
        marker: { fontSize: 13, color: c.textMuted, marginTop: 4 },
        markerValue: { color: c.text, fontWeight: '700' },
        quote: { flex: 1, fontSize: 13.5, lineHeight: 20, color: c.text },
        buttonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
        secondaryButton: {
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: c.infoSoft,
            borderRadius: 12,
            minHeight: 48, padding: 8,
        },
        secondaryButtonText: { fontWeight: '700', fontSize: 14, color: c.text },
        primaryButtonWide: {
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: c.primary,
            borderRadius: 12,
            minHeight: 48, padding: 8,
        },
        honorBox: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            backgroundColor: c.infoSoft,
            borderRadius: 12,
            padding: 12,
            marginTop: 14,
        },
        honorIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' },
        honorTitle: { fontSize: 14, fontWeight: '700', color: c.text },
        honorSub: { fontSize: 12, color: c.textMuted, marginTop: 2 },
        shareButton: { backgroundColor: c.card, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 },
        shareText: { fontWeight: '700', color: c.text, fontSize: 13.5 },
    });

const styles = createStyles(colors);
