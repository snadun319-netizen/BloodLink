import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DonorProfile } from '../types/profile';
import { formatMonthYear, getInitials } from '../utils/format';
import { useLanguage } from '../../i18n';
import { profileColors as c } from './profilePresentation';

export default function ProfileHeaderCard({ profile, onEdit }: {
    profile: DonorProfile; onEdit: () => void;
}) {
    const { language, t } = useLanguage();
    const verified = profile.bloodGroupVerification === 'approved';
    const status = verified ? t('profileHeader.verified') : profile.bloodGroupVerification === 'pending'
        ? t('profileHeader.pending') : profile.bloodGroupVerification === 'rejected' ? t('profileHeader.rejected') : t('profileHeader.notVerified');

    return (
        <View style={s.panel}>
            {/* Subtle layered depth accents */}
            <View pointerEvents="none" style={s.glowTopRight} />
            <View pointerEvents="none" style={s.glowBottomLeft} />

            <View style={s.body}>
                <View style={s.top}>
                    <View style={s.avatarRing}>
                        <View style={s.avatar}>
                            <Text style={s.initials}>{getInitials(profile.fullName)}</Text>
                        </View>
                    </View>

                    <View style={s.groupBadge}>
                        <View style={s.groupHeader}>
                            <Ionicons name="water" size={14} color="#FCE7EA" />
                            <Text style={s.groupLabel}>{t('profileHeader.bloodGroup')}</Text>
                        </View>
                        <Text style={s.blood}>{profile.bloodGroup}</Text>
                    </View>
                </View>

                <View style={s.identityRow}>
                    <View style={s.identityText}>
                        <Text style={s.name} numberOfLines={2}>{profile.fullName}</Text>
                        <View style={s.sinceRow}>
                            <Ionicons name="calendar-outline" size={13} color="#F5CCD3" />
                            <Text style={s.since}>{t('profileHeader.donorSince', { date: formatMonthYear(profile.donorSince, language) })}</Text>
                        </View>
                    </View>

                    <Pressable
                        onPress={onEdit}
                        accessibilityRole="button"
                        accessibilityLabel={t('profile.editProfile')}
                        style={({ pressed }) => [s.editBtn, pressed && s.editBtnPressed]}
                    >
                        <Ionicons name="create-outline" size={16} color="#FFFFFF" />
                        <Text style={s.editText}>{t('common.edit')}</Text>
                    </Pressable>
                </View>
            </View>

            <View style={s.footer}>
                <View style={s.idBlock}>
                    <Text style={s.label}>{t('profileHeader.donorId')}</Text>
                    <Text selectable style={s.id}>#{profile.id}</Text>
                </View>

                <View style={[s.statusPill, verified && s.statusPillVerified]}>
                    <Ionicons
                        name={verified ? 'shield-checkmark' : 'shield-outline'}
                        size={14}
                        color="#FFFFFF"
                    />
                    <Text style={s.statusText}>{status}</Text>
                </View>
            </View>
        </View>
    );
}

const s = StyleSheet.create({
    panel: {
        backgroundColor: c.primary,
        borderRadius: 24,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.14)',
        shadowColor: c.primary,
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.24,
        shadowRadius: 18,
        elevation: 6,
    },
    glowTopRight: {
        position: 'absolute',
        top: -54,
        right: -36,
        width: 170,
        height: 170,
        borderRadius: 85,
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    glowBottomLeft: {
        position: 'absolute',
        bottom: -70,
        left: -40,
        width: 190,
        height: 190,
        borderRadius: 95,
        backgroundColor: 'rgba(64, 6, 16, 0.24)',
    },
    body: {
        paddingHorizontal: 22,
        paddingTop: 22,
        paddingBottom: 20,
    },
    top: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 16,
    },
    avatarRing: {
        width: 66,
        height: 66,
        borderRadius: 33,
        backgroundColor: 'rgba(255, 255, 255, 0.18)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatar: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    initials: {
        fontSize: 21,
        fontWeight: '700',
        color: c.primary,
        letterSpacing: 0.4,
    },
    groupBadge: {
        backgroundColor: 'rgba(255, 255, 255, 0.13)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.22)',
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 9,
        alignItems: 'center',
        minWidth: 96,
    },
    groupHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    groupLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: '#FCE7EA',
    },
    blood: {
        fontSize: 28,
        lineHeight: 33,
        fontWeight: '700',
        color: '#FFFFFF',
        marginTop: 2,
        letterSpacing: 0.3,
    },
    identityRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        marginTop: 20,
    },
    identityText: {
        flex: 1,
        minWidth: 0,
    },
    name: {
        fontSize: 24,
        lineHeight: 30,
        fontWeight: '700',
        color: '#FFFFFF',
        letterSpacing: -0.2,
    },
    sinceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 5,
    },
    since: {
        fontSize: 13,
        lineHeight: 18,
        color: '#F5CCD3',
        fontWeight: '500',
    },
    editBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 40,
        paddingHorizontal: 13,
        borderRadius: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.15)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.24)',
    },
    editBtnPressed: {
        backgroundColor: 'rgba(255, 255, 255, 0.24)',
    },
    editText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#FFFFFF',
    },
    footer: {
        backgroundColor: 'rgba(64, 6, 16, 0.28)',
        borderTopWidth: 1,
        borderTopColor: 'rgba(255, 255, 255, 0.14)',
        paddingHorizontal: 22,
        paddingVertical: 14,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    idBlock: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 8,
    },
    label: {
        color: '#F5CCD3',
        fontSize: 11,
        lineHeight: 16,
        fontWeight: '700',
        letterSpacing: 0.8,
    },
    id: {
        color: '#FFFFFF',
        fontSize: 16,
        lineHeight: 22,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    statusPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: 'rgba(255, 255, 255, 0.10)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.18)',
        flexShrink: 1,
    },
    statusPillVerified: {
        backgroundColor: 'rgba(255, 255, 255, 0.16)',
        borderColor: 'rgba(255, 255, 255, 0.28)',
    },
    statusText: {
        color: '#FFFFFF',
        fontSize: 12,
        lineHeight: 16,
        fontWeight: '600',
        flexShrink: 1,
    },
});
