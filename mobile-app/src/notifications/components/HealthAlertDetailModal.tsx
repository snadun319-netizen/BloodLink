import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppButton, AppCenterModal } from '../../components/ui';
import { typography } from '../../theme/tokens';
import { ColorPalette } from '../../profile/theme';
import { notificationColors as colors } from './notificationPresentation';
import { PrivateHealthMessage, acknowledgeHealthAlert } from '../services/notificationsService';

interface Props {
  visible: boolean;
  alert: PrivateHealthMessage | null;
  loading?: boolean;
  error?: string;
  onClose: () => void;
  onRetry?: () => void;
  onAcknowledged?: (alertId: number, acknowledgedAt: string) => void;
}

function severityTone(
  severity: PrivateHealthMessage['severity'],
  c: ColorPalette,
): { bg: string; text: string } {
  switch (severity) {
    case 'Critical':
      return { bg: c.dangerSoft, text: c.danger };
    case 'High':
      return { bg: '#FFF1E6', text: '#B45309' };
    case 'Moderate':
      return { bg: '#EFF6FF', text: '#1D4ED8' };
    default:
      return { bg: c.background, text: c.textMuted };
  }
}

export function HealthAlertDetailModal({
  visible,
  alert,
  loading = false,
  error = '',
  onClose,
  onRetry,
  onAcknowledged,
}: Props) {
  const styles = createStyles(colors);
  const [ackBusy, setAckBusy] = useState(false);
  const [ackError, setAckError] = useState('');

  const handleAcknowledge = async () => {
    if (!alert?.id || ackBusy) return;
    setAckBusy(true);
    setAckError('');
    try {
      const updated = await acknowledgeHealthAlert(alert.id);
      onAcknowledged?.(alert.id, updated.acknowledged_at);
    } catch (err) {
      setAckError(
        err instanceof Error ? err.message : 'Could not record acknowledgement. Please try again.',
      );
    } finally {
      setAckBusy(false);
    }
  };

  const tone = severityTone(alert?.severity, colors);
  const isAcknowledged = alert?.acknowledgement_status === 'Acknowledged';

  return (
    <AppCenterModal
      visible={visible}
      onClose={onClose}
      busy={ackBusy}
      accessibilityLabel={alert?.subject || 'Confidential health alert'}
      cardStyle={styles.card}
    >
      <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <Text style={styles.eyebrow}>Private health alert</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close health alert"
              onPress={onClose}
              style={styles.closeIcon}
            >
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.muted}>Loading confidential details...</Text>
            </View>
          ) : error ? (
            <View>
              <Text accessibilityRole="alert" style={styles.errorText}>
                {error}
              </Text>
              {onRetry && <AppButton label="Try again" onPress={onRetry} />}
            </View>
          ) : alert ? (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
              <Text style={styles.title}>{alert.subject}</Text>
              <View style={styles.badgeRow}>
                {!!alert.severity && (
                  <View style={[styles.badge, { backgroundColor: tone.bg }]}>
                    <Text style={[styles.badgeText, { color: tone.text }]}>{alert.severity}</Text>
                  </View>
                )}
                {!!alert.alert_status && (
                  <View style={[styles.badge, { backgroundColor: colors.background }]}>
                    <Text style={[styles.badgeText, { color: colors.text }]}>
                      {alert.alert_status}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.metaGrid}>
                <Text style={styles.metaLine}>
                  <Text style={styles.metaLabel}>Issuing institution: </Text>
                  {alert.institution}
                </Text>
                {!!alert.donation_date && (
                  <Text style={styles.metaLine}>
                    <Text style={styles.metaLabel}>Related donation: </Text>
                    {alert.donation_date}
                  </Text>
                )}
                {!!alert.screening_status && (
                  <Text style={styles.metaLine}>
                    <Text style={styles.metaLabel}>Screening status: </Text>
                    {alert.screening_status}
                  </Text>
                )}
                {!!alert.review_date && (
                  <Text style={styles.metaLine}>
                    <Text style={styles.metaLabel}>Follow-up / review date: </Text>
                    {alert.review_date}
                  </Text>
                )}
              </View>

              <View style={styles.messageBox}>
                <Text style={styles.messageText}>{alert.message}</Text>
              </View>

              {!!alert.resolution_notes && (
                <View style={styles.detailBlock}>
                  <Text style={styles.blockTitle}>Resolution notes</Text>
                  <Text style={styles.blockBody}>{alert.resolution_notes}</Text>
                </View>
              )}
              {!!alert.recommended_actions && (
                <View style={styles.detailBlock}>
                  <Text style={styles.blockTitle}>Recommended next steps</Text>
                  <Text style={styles.blockBody}>{alert.recommended_actions}</Text>
                </View>
              )}

              {!!alert.follow_up_instructions && (
                <View style={styles.detailBlock}>
                  <Text style={styles.blockTitle}>Follow-up instructions</Text>
                  <Text style={styles.blockBody}>{alert.follow_up_instructions}</Text>
                </View>
              )}

              {!!alert.contact_details && (
                <View style={styles.detailBlock}>
                  <Text style={styles.blockTitle}>Authorized blood bank contact</Text>
                  <Text style={styles.blockBody}>{alert.contact_details}</Text>
                </View>
              )}

              <View style={styles.disclaimerBox}>
                <Ionicons name="information-circle-outline" size={18} color={colors.textMuted} />
                <Text style={styles.disclaimerText}>
                  {alert.disclaimer ||
                    'An initial or reactive screening result is not a confirmed diagnosis and requires further clinical evaluation by qualified blood-bank personnel.'}
                </Text>
              </View>

              {!!ackError && (
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {ackError}
                </Text>
              )}

              {alert.id ? (
                isAcknowledged ? (
                  <View style={styles.ackBanner}>
                    <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                    <Text style={styles.ackBannerText}>
                      Receipt acknowledged
                      {alert.acknowledged_at
                        ? ` on ${new Date(alert.acknowledged_at).toLocaleDateString('en-GB', { timeZone: 'Asia/Colombo' })}`
                        : ''}
                      . Acknowledgement confirms you viewed this notice and is not a diagnosis.
                    </Text>
                  </View>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Acknowledge receipt of health alert"
                    disabled={ackBusy}
                    onPress={handleAcknowledge}
                    style={({ pressed }) => [
                      styles.ackButton,
                      (ackBusy || pressed) && { opacity: 0.75 },
                    ]}
                  >
                    {ackBusy ? (
                      <ActivityIndicator size="small" color={colors.onPrimary} />
                    ) : (
                      <Ionicons name="checkmark-outline" size={18} color={colors.onPrimary} />
                    )}
                    <Text style={styles.ackButtonText}>
                      {ackBusy ? 'Recording acknowledgement...' : 'Acknowledge receipt'}
                    </Text>
                  </Pressable>
                )
              ) : null}
            </ScrollView>
          ) : null}

          <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>Close</Text>
          </Pressable>
    </AppCenterModal>
  );
}

const createStyles = (c: ColorPalette) =>
  StyleSheet.create({
    card: {
      backgroundColor: c.card,
      borderRadius: 18,
      padding: 18,
      width: '100%',
      maxWidth: 520,
      alignSelf: 'center',
      maxHeight: '88%',
      borderWidth: 1,
      borderColor: c.border,
      gap: 0,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
      marginBottom: 12,
    },
    headerTitleWrap: { flex: 1 },
    eyebrow: {
      ...typography.label,
      color: c.primary,
      marginTop: 11,
    },
    title: {
      ...typography.section,
      color: c.text,
    },
    closeIcon: {
      minWidth: 44,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    center: { paddingVertical: 28, alignItems: 'center', gap: 10 },
    muted: { ...typography.description, color: c.textMuted },
    errorText: { ...typography.body, color: c.danger, marginVertical: 10 },
    body: { gap: 12, paddingBottom: 8 },
    badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    badgeText: { ...typography.badge },
    metaGrid: { gap: 4 },
    metaLine: { ...typography.description, color: c.text },
    metaLabel: { fontWeight: '600', color: c.textMuted },
    messageBox: {
      backgroundColor: c.background,
      borderRadius: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: c.border,
    },
    messageText: { ...typography.body, color: c.text, lineHeight: 22 },
    detailBlock: { gap: 4 },
    blockTitle: { ...typography.label, color: c.textMuted },
    blockBody: { ...typography.body, color: c.text },
    disclaimerBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: c.background,
      borderRadius: 10,
      padding: 10,
    },
    disclaimerText: { ...typography.supporting, color: c.textMuted, flex: 1 },
    ackBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: c.successSoft,
      borderRadius: 10,
      padding: 12,
    },
    ackBannerText: { ...typography.supporting, color: c.success, flex: 1 },
    ackButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: c.primary,
      borderRadius: 12,
      minHeight: 48,
      paddingHorizontal: 16,
    },
    ackButtonText: { ...typography.button, color: c.onPrimary },
    closeButton: {
      marginTop: 10,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderTopWidth: 1,
      borderTopColor: c.border,
      paddingTop: 10,
    },
    closeButtonText: { ...typography.button, color: c.primary },
  });
