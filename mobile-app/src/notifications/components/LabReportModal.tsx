// src/notifications/components/LabReportModal.tsx
import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppBottomSheet } from '../../components/ui/AppBottomSheet';
import { ColorPalette, radius, useTheme } from '../../profile/theme';
import { formatDate } from '../../profile/utils/format';
import { sharePdf } from '../../shared/pdf/pdfService';
import { buildLabReportHtml } from '../../shared/pdf/pdfTemplates';
import { useLanguage } from '../../i18n';
import { AppNotification } from '../types/notifications';

const FONT_CAP = 1.2;

interface Props {
  visible: boolean;
  notification: AppNotification | null;
  donorName?: string;
  isMock: boolean;
  onClose: () => void;
}

function displayDate(iso: string): string {
  return Number.isNaN(new Date(iso).getTime()) ? iso : formatDate(iso);
}

export default function LabReportModal({ visible, notification, donorName, isMock, onClose }: Props) {
  const { colors } = useTheme();
  const { language, t } = useLanguage();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [busy, setBusy] = useState(false);

  const report = notification?.labReport;
  if (!notification || !report) return null;

  const dateText = Number.isNaN(new Date(notification.createdAt).getTime())
    ? notification.createdAt
    : formatDate(notification.createdAt, language);
  const name = donorName && donorName.trim() ? donorName.trim() : t('home.valuedDonor');

  const handleShare = async () => {
    setBusy(true);
    try {
      const html = buildLabReportHtml({
        donorName: donorName ?? '',
        donationDate: dateText,
        reportedBy: notification.subtitle ?? '',
        hemoglobin: report.hemoglobin,
        volumeMl: report.volumeMl,
        infectiousDiseases: report.infectiousDiseases,
        allClear: report.allClear,
        doctorMessage: report.doctorMessage,
        isMock,
      }, language);
      await sharePdf(html, t('labModal.pdfShareTitle'), 'portrait');
    } catch {
      Alert.alert(t('labModal.pdfErrorTitle'), t('labModal.pdfErrorBody'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppBottomSheet visible={visible} onClose={onClose} busy={busy} accessibilityLabel={t('labModal.title')} maxHeight="88%" sheetStyle={styles.sheet}>
          <View style={styles.headerRow}>
            <Text style={styles.title} maxFontSizeMultiplier={FONT_CAP} numberOfLines={1}>
              {t('labModal.title')}
            </Text>
            <Pressable onPress={onClose} style={styles.closeButton} accessibilityRole="button" accessibilityLabel={t('labModal.closeA11y')}>
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            {isMock && (
              <View style={styles.sample}>
                <Text style={styles.sampleText} maxFontSizeMultiplier={FONT_CAP}>
                  {t('labModal.sampleBanner')}
                </Text>
              </View>
            )}

            <View style={styles.card}>
              <Text style={styles.cardTitle} maxFontSizeMultiplier={FONT_CAP}>
                {t('labModal.cardTitle')}
              </Text>
              <Row styles={styles} label={t('labModal.donor')} value={name} />
              <Row styles={styles} label={t('labModal.donationDate')} value={dateText} />
              <Row styles={styles} label={t('labModal.reportedBy')} value={notification.subtitle || '-'} />
            </View>

            <View style={styles.card}>
              <Row styles={styles} label={t('labModal.hemoglobin')} value={report.hemoglobin || '-'} />
              <Row
                styles={styles}
                label={t('labModal.volume')}
                value={Number.isFinite(report.volumeMl) ? `${report.volumeMl} mL` : '-'}
              />
              <Row styles={styles} label={t('labModal.infectiousMarkers')} value={report.infectiousDiseases || '-'} />
              <View style={styles.statusRow}>
                <Text style={styles.rowLabel} maxFontSizeMultiplier={FONT_CAP}>{t('labModal.overallStatus')}</Text>
                <View style={[styles.badge, { backgroundColor: report.allClear ? colors.successSoft : colors.warningSoft }]}>
                  <Text
                    style={[styles.badgeText, { color: report.allClear ? colors.success : colors.warning }]}
                    maxFontSizeMultiplier={FONT_CAP}
                  >
                    {report.allClear ? t('labModal.allClear') : t('labModal.reviewRequired')}
                  </Text>
                </View>
              </View>
            </View>

            <View style={[styles.card, styles.noteCard]}>
              <Text style={styles.noteTitle} maxFontSizeMultiplier={FONT_CAP}>{t('labModal.doctorsNote')}</Text>
              <Text style={styles.note} maxFontSizeMultiplier={FONT_CAP}>
                &ldquo;{report.doctorMessage || '-'}&rdquo;
              </Text>
            </View>

            <Text style={styles.disclaimer} maxFontSizeMultiplier={FONT_CAP}>
              {t('labModal.disclaimer')}
            </Text>

            <Pressable
              onPress={handleShare}
              disabled={busy}
              style={[styles.shareButton, busy && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={t('labModal.shareA11y')}
            >
              {busy ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <>
                  <Ionicons name="share-outline" size={18} color={colors.onPrimary} />
                  <Text style={styles.shareText} maxFontSizeMultiplier={FONT_CAP}>{t('labModal.shareBtn')}</Text>
                </>
              )}
            </Pressable>
          </ScrollView>
    </AppBottomSheet>
  );
}

function Row({
  label,
  value,
  styles,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel} maxFontSizeMultiplier={FONT_CAP}>{label}</Text>
      <Text style={styles.rowValue} maxFontSizeMultiplier={FONT_CAP}>{value}</Text>
    </View>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
    sheet: {
      maxHeight: '90%',
      backgroundColor: c.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingTop: 16,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 12 },
    title: { flex: 1, fontSize: 17, lineHeight: 24, fontWeight: '600', color: c.text, letterSpacing: -0.1 },
    closeButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' },
    content: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
    sample: { backgroundColor: c.warningSoft, borderRadius: radius.sm, paddingVertical: 6, alignItems: 'center' },
    sampleText: { color: c.warning, fontSize: 12, fontWeight: '700' },
    card: { backgroundColor: c.card, borderRadius: 18, borderWidth: 1, borderColor: c.border, padding: 16, gap: 8 },
    cardTitle: { fontSize: 15, lineHeight: 22, fontWeight: '700', color: c.text, marginBottom: 4 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    rowLabel: { fontSize: 13, color: c.textMuted },
    rowValue: { fontSize: 13, fontWeight: '700', color: c.text, flexShrink: 1, textAlign: 'right', marginLeft: 12 },
    statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    badge: { borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 4 },
    badgeText: { fontSize: 12, fontWeight: '700' },
    noteCard: { borderLeftWidth: 3, borderLeftColor: c.primary },
    noteTitle: { fontSize: 13, fontWeight: '700', color: c.text },
    note: { fontSize: 13.5, color: c.text, lineHeight: 20, fontStyle: 'italic' },
    disclaimer: { fontSize: 12, color: c.textMuted, textAlign: 'center', lineHeight: 18 },
    shareButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: c.primary, borderRadius: radius.md, height: 50 },
    shareText: { color: c.onPrimary, fontSize: 14, fontWeight: '700' },
  });