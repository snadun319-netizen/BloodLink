import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLanguage } from '../../i18n';
import { HistorySummary } from '../types/history';
import { formatVolume } from '../utils/historyFormat';
import { historyColors as c } from './historyPresentation';

export default function ImpactCard({ summary }: { summary: HistorySummary }) {
    const { t } = useLanguage();
    return <View style={s.panel}>
        <View style={s.heading}>
            <Text style={s.title}>{t('impact.title')}</Text>
            {!!summary.bloodGroup && <View style={s.group}><Ionicons name="water-outline" size={15} color={c.primary} /><Text style={s.groupText}>{summary.bloodGroup}</Text></View>}
        </View>
        <View style={s.stats}>
            <View style={s.stat}><Text style={s.value}>{summary.totalDonations}</Text><Text style={s.label}>{t('impact.totalDonations')}</Text></View>
            <View style={[s.stat, s.volume]}><Text style={s.volumeValue}>{formatVolume(summary.totalVolumeMl)}</Text><Text style={s.label}>{t('impact.volumeDonated')}</Text></View>
        </View>
    </View>;
}
const s = StyleSheet.create({
    panel: { backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderTopWidth: 3, borderTopColor: c.primary, borderRadius: 16, padding: 20, shadowColor: c.text, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.03, shadowRadius: 6, elevation: 1 },
    heading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
    title: { fontSize: 14, lineHeight: 21, fontWeight: '500', color: c.text },
    group: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: c.primarySoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
    groupText: { color: c.primary, fontSize: 14, lineHeight: 20, fontWeight: '600' },
    stats: { flexDirection: 'row', gap: 16, marginTop: 22, alignItems: 'center' },
    stat: { flex: 1, minWidth: 0 }, volume: { borderLeftWidth: 1, borderLeftColor: c.border, paddingLeft: 20 },
    value: { fontSize: 42, lineHeight: 50, color: c.primary, fontWeight: '600' },
    volumeValue: { fontSize: 28, lineHeight: 38, color: c.text, fontWeight: '500' },
    label: { color: c.textMuted, fontSize: 12, lineHeight: 18, marginTop: 4 },
});
