import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppButton, AppCenterModal } from '../../components/ui';
import { useLanguage } from '../../i18n';
import { useDirections } from '../../requests/hooks/useDirections';
import { typography } from '../../theme/tokens';
import { BloodCampDetails, fetchCampFlyerBlob } from '../services/notificationsService';
import { CampMapPreview } from './CampMapPreview';
import { notificationColors as colors } from './notificationPresentation';

interface Props {
  visible: boolean;
  notificationId: string | null;
  camp: BloodCampDetails | null;
  loading?: boolean;
  error?: string;
  onClose: () => void;
  onRetry?: () => void;
}

export function CampDetailModal({
  visible,
  notificationId,
  camp,
  loading = false,
  error = '',
  onClose,
  onRetry,
}: Props) {
  const { t, td, tDistrict } = useLanguage();
  const { locating, directionsError, handleOpenDirections } = useDirections(
    camp ? { latitude: camp.latitude, longitude: camp.longitude } : null,
  );
  const [flyerBusy, setFlyerBusy] = useState(false);
  const [flyerError, setFlyerError] = useState('');
  const [flyerPreviewUri, setFlyerPreviewUri] = useState<string | null>(null);

  useEffect(() => {
    setFlyerError('');
    setFlyerBusy(false);
    setFlyerPreviewUri((prev) => {
      if (prev && Platform.OS === 'web' && prev.startsWith('blob:')) {
        URL.revokeObjectURL(prev);
      }
      return null;
    });
  }, [notificationId, visible]);

  const handleOpenFlyer = async () => {
    if (!notificationId || !camp?.flyer || flyerBusy) return;
    setFlyerBusy(true);
    setFlyerError('');
    try {
      const { blob, mimeType } = await fetchCampFlyerBlob(notificationId);
      const isImage = mimeType.startsWith('image/');
      if (Platform.OS === 'web') {
        const objectUrl = URL.createObjectURL(blob);
        if (isImage) {
          setFlyerPreviewUri((prev) => {
            if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
            return objectUrl;
          });
        } else {
          const anchor = document.createElement('a');
          anchor.href = objectUrl;
          anchor.download = camp.flyer.fileName || 'camp-flyer.pdf';
          anchor.target = '_blank';
          anchor.rel = 'noopener noreferrer';
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
          setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
        }
      } else if (isImage) {
        const dataUri = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () =>
            typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Failed'));
          reader.onerror = () => reject(new Error('Failed'));
          reader.readAsDataURL(blob);
        });
        setFlyerPreviewUri(dataUri);
      } else {
        setFlyerError(t('campModal.pdfMobileOnly'));
      }
    } catch (e) {
      setFlyerError(e instanceof Error ? td(e.message) : t('campModal.flyerLoadError'));
    } finally {
      setFlyerBusy(false);
    }
  };

  return (
    <AppCenterModal
      visible={visible}
      onClose={onClose}
      accessibilityLabel={camp?.title || t('campModal.a11yTitle')}
      cardStyle={styles.card}
    >
      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('campModal.eyebrow')}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('campModal.closeA11y')}
          onPress={onClose}
          style={styles.closeIcon}
        >
          <Ionicons name="close" size={22} color={colors.text} />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.muted}>{t('campModal.loading')}</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{td(error)}</Text>
          {onRetry && <AppButton label={t('common.retry')} onPress={onRetry} />}
        </View>
      ) : camp ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {camp.status === 'Cancelled' && (
            <View style={styles.cancelledBanner}>
              <Ionicons name="alert-circle" size={18} color={colors.danger} />
              <View style={{ flex: 1 }}>
                <Text style={styles.cancelledTitle}>{t('campModal.cancelledTitle')}</Text>
                {!!camp.cancellationReason && (
                  <Text style={styles.cancelledReason}>{camp.cancellationReason}</Text>
                )}
              </View>
            </View>
          )}

          <Text style={styles.title}>{camp.title}</Text>
          <Text style={styles.org}>{t('campModal.organizedBy', { org: camp.organizationName })}</Text>

          <View style={styles.metaBox}>
            <View style={styles.metaRow}>
              <Ionicons name="calendar-outline" size={17} color={colors.primary} />
              <Text style={styles.metaText}>{camp.eventDate}</Text>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="time-outline" size={17} color={colors.primary} />
              <Text style={styles.metaText}>
                {t('campModal.timeRange', { start: camp.startTime, end: camp.endTime })}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={17} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.metaText}>{camp.venueName}</Text>
                <Text style={styles.address}>{camp.venueAddress}</Text>
                <Text style={styles.district}>
                  {t('campModal.district', { district: tDistrict(camp.district) })}
                </Text>
              </View>
            </View>
          </View>

          <Text style={styles.sectionLabel}>{t('campModal.about')}</Text>
          <Text style={styles.description}>{camp.description}</Text>

          <Text style={styles.sectionLabel}>{t('campModal.location')}</Text>
          <CampMapPreview latitude={camp.latitude} longitude={camp.longitude} title={camp.venueName} />

          <AppButton
            label={locating ? t('campModal.locating') : t('campModal.directions')}
            onPress={() => void handleOpenDirections()}
            loading={locating}
            disabled={locating}
          />
          {!!directionsError && <Text style={styles.errorText}>{td(directionsError)}</Text>}

          {camp.flyer && (
            <View style={styles.flyerBox}>
              <Text style={styles.sectionLabel}>{t('campModal.flyer')}</Text>
              <AppButton
                label={
                  flyerBusy
                    ? t('campModal.loadingFlyer')
                    : camp.flyer.mimeType.startsWith('image/')
                      ? t('campModal.viewFlyer')
                      : t('campModal.downloadFlyer', { fileName: camp.flyer.fileName })
                }
                variant="secondary"
                onPress={() => void handleOpenFlyer()}
                loading={flyerBusy}
                disabled={flyerBusy}
              />
              {!!flyerError && <Text style={styles.errorText}>{td(flyerError)}</Text>}
              {flyerPreviewUri && (
                <Image
                  source={{ uri: flyerPreviewUri }}
                  style={styles.flyerImage}
                  resizeMode="contain"
                  accessibilityLabel={camp.flyer.fileName}
                />
              )}
            </View>
          )}
        </ScrollView>
      ) : null}
    </AppCenterModal>
  );
}

const styles = StyleSheet.create({
  card: { maxWidth: 460, maxHeight: '88%', padding: 18 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  eyebrow: { fontSize: 12, fontWeight: '700', color: colors.primary, textTransform: 'uppercase', letterSpacing: 0.6 },
  closeIcon: { padding: 4 },
  center: { paddingVertical: 28, alignItems: 'center', gap: 12 },
  muted: { ...typography.body, color: colors.textMuted },
  errorText: { fontSize: 13, color: colors.danger, marginTop: 4 },
  scroll: { flexGrow: 0 },
  body: { gap: 12, paddingBottom: 8 },
  cancelledBanner: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: colors.dangerSoft,
    padding: 12,
    borderRadius: 10,
    alignItems: 'flex-start',
  },
  cancelledTitle: { fontSize: 14, fontWeight: '700', color: colors.danger },
  cancelledReason: { fontSize: 13, color: colors.text, marginTop: 2 },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  org: { fontSize: 14, color: colors.textMuted },
  metaBox: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metaRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  metaText: { fontSize: 14, fontWeight: '600', color: colors.text },
  address: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  district: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: colors.text, marginTop: 4 },
  description: { fontSize: 14, lineHeight: 20, color: colors.text },
  flyerBox: { gap: 8, marginTop: 4 },
  flyerImage: { width: '100%', height: 240, borderRadius: 10, backgroundColor: colors.background },
});
