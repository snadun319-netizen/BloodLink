import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLanguage } from '../../i18n';
import { formatDate } from '../../profile/utils/format';
import { DonationRecord } from '../types/history';
import { historyColors as c } from './historyPresentation';

interface Props {
    record: DonationRecord;
    onViewCertificate: (record: DonationRecord) => void;
    isLast?: boolean;
}
export default function DonationCard({ record, onViewCertificate, isLast = false }: Props) {
    const { language, t, td } = useLanguage();
    const verified = record.status === 'verified';
    return <View style={s.entry}>
        <View style={s.rail} accessible={false}>
            <View style={s.dot} />
            {!isLast && <View style={s.line} />}
        </View>
        <View style={[s.content, !isLast && s.separator]}>
            <View style={s.dateRow}>
                <Text style={s.date}>{formatDate(record.donatedAt, language)}</Text>
                <View style={s.status}>
                    <Ionicons name={verified ? 'checkmark-circle-outline' : 'time-outline'} size={15} color={verified ? c.success : c.warning} />
                    <Text style={[s.statusText, { color: verified ? c.success : c.warning }]}>{verified ? t('donationCard.verified') : t('donationCard.pending')}</Text>
                </View>
            </View>
            <Text style={s.hospital}>{record.hospitalName}</Text>
            <Text style={s.meta}>{td(record.donationType)}, {record.volumeMl} mL</Text>
            {!!record.note && <Text style={s.note}>{record.note}</Text>}
            <Pressable onPress={() => onViewCertificate(record)} accessibilityRole="button"
                accessibilityLabel={t('donationCard.viewCertificateA11y', { hospital: record.hospitalName })}
                style={({ pressed }) => [s.certificate, pressed && { opacity: 0.65 }]}>
                <Ionicons name="document-text-outline" size={17} color={c.primary} />
                <Text style={s.action}>{t('donationCard.viewCertificate')}</Text><Ionicons name="chevron-forward" size={16} color={c.primary} />
            </Pressable>
        </View>
    </View>;
}
const s = StyleSheet.create({
    entry: { flexDirection: 'row', gap: 14 },
    rail: { width: 12, alignItems: 'center', paddingTop: 6 },
    dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: c.primary, backgroundColor: c.background },
    line: { width: 1, flex: 1, backgroundColor: c.border, marginTop: 6 },
    content: { flex: 1, minWidth: 0, paddingBottom: 22, marginBottom: 10 },
    separator: { borderBottomWidth: 1, borderBottomColor: c.border },
    dateRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    date: { fontSize: 13, lineHeight: 20, fontWeight: '600', color: c.primary },
    status: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    statusText: { fontSize: 12, lineHeight: 18, fontWeight: '500' },
    hospital: { fontSize: 17, lineHeight: 25, fontWeight: '600', color: c.text, marginTop: 10 },
    meta: { fontSize: 13, lineHeight: 21, color: c.textMuted, marginTop: 5 },
    note: { fontSize: 13, lineHeight: 21, color: c.textMuted, marginTop: 8 },
    certificate: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', paddingVertical: 12, minHeight: 48, marginTop: 6 },
    action: { color: c.primary, fontSize: 13, lineHeight: 20, fontWeight: '600', flexShrink: 1 },
});
