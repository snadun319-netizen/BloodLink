import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DonorProfile } from '../types/profile';
import { formatMonthYear, getInitials } from '../utils/format';
import { profileColors as c } from './profilePresentation';

export default function ProfileHeaderCard({ profile, onEdit }: {
    profile: DonorProfile; onEdit: () => void;
}) {
    const verified = profile.bloodGroupVerification === 'approved';
    const status = verified ? 'Blood group verified' : profile.bloodGroupVerification === 'pending'
        ? 'Verification pending' : profile.bloodGroupVerification === 'rejected' ? 'Verification rejected' : 'Not yet verified';
    return <View style={s.panel}>
        <View style={s.top}>
            <View style={s.avatar}><Text style={s.initials}>{getInitials(profile.fullName)}</Text></View>
            <View style={s.group}><Ionicons name="water-outline" size={18} color="#FFFFFF" />
                <Text style={s.blood}>{profile.bloodGroup}</Text><Text style={s.groupLabel}>Blood group</Text></View>
        </View>
        <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel="Edit profile"
            style={({ pressed }) => [s.identity, pressed && { opacity: 0.75 }]}>
            <Text style={s.name}>{profile.fullName}</Text>
            <Ionicons name="create-outline" size={20} color="#FFFFFF" />
        </Pressable>
        <Text style={s.since}>Donor since {formatMonthYear(profile.donorSince)}</Text>
        <View style={s.bottom}>
            <View style={s.idBlock}><Text style={s.label}>DONOR ID</Text><Text selectable style={s.id}>#{profile.id}</Text></View>
            <View style={s.status}><Ionicons name={verified ? 'shield-checkmark-outline' : 'shield-outline'} size={16} color="#FFFFFF" />
                <Text style={s.statusText}>{status}</Text></View>
        </View>
    </View>;
}
const s = StyleSheet.create({
    panel: { backgroundColor: c.primary, borderRadius: 24, padding: 24, shadowColor: c.primary, shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.12, shadowRadius: 12, elevation: 3 },
    top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 },
    avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
    initials: { fontSize: 23, fontWeight: '600', color: c.primary },
    group: { alignItems: 'center', gap: 3 }, blood: { fontSize: 34, lineHeight: 40, fontWeight: '700', color: '#FFFFFF' },
    groupLabel: { fontSize: 11, color: '#F0DCE3' },
    identity: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, marginTop: 12 },
    name: { fontSize: 27, lineHeight: 34, fontWeight: '600', color: '#FFFFFF', flex: 1 },
    since: { fontSize: 13, lineHeight: 20, color: '#F0DCE3' },
    bottom: { borderTopWidth: 1, borderTopColor: '#905367', marginTop: 22, paddingTop: 18, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
    idBlock: { flexShrink: 1 }, label: { color: '#F0DCE3', fontSize: 12, lineHeight: 18 },
    id: { color: '#FFFFFF', fontSize: 18, lineHeight: 26, fontWeight: '600' },
    status: { flexDirection: 'row', gap: 6, alignItems: 'center', flexShrink: 1 },
    statusText: { color: '#FFFFFF', fontSize: 12, lineHeight: 18, flexShrink: 1 },
});
