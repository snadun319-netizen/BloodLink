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
  useWindowDimensions,
  View,
} from 'react-native';
import { AppButton, AppCenterModal } from '../../components/ui';
import { useLanguage } from '../../i18n';
import { formatDate } from '../../profile/utils/format';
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
  const { language, t, td, tDistrict } = useLanguage();
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  // Percentage maxHeight does not resolve inside the centered modal wrapper on
  // web, so the card overflowed the viewport. Use explicit pixel limits instead.
  const cardMaxHeight = Math.max(320, Math.round(windowHeight - 72));
  const flyerHeight = Math.min(420, Math.max(220, Math.round(Math.min(windowWidth, 520) * 1.1)));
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
      cardStyle={[styles.card, { maxHeight: cardMaxHeight }]}
    >
      <View style={styles.header}>
        <View style={styles.eyebrowWrap}>
          <View style={styles.eyebrowIcon}>
            <Ionicons name="calendar" size={16} color={colors.primary} />
          </View>
          <Text style={styles.eyebrow} numberOfLines={1}>{t('campModal.eyebrow')}</Text>
        </View>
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
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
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
              <Ionicons name="calendar-outline" size={17} color={colors.primary} style={styles.metaIcon} />
              <Text style={styles.metaText}>{formatDate(camp.eventDate, language)}</Text>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="time-outline" size={17} color={colors.primary} style={styles.metaIcon} />
              <Text style={styles.metaText}>
                {t('campModal.timeRange', {
                  start: camp.startTime.slice(0, 5),
                  end: camp.endTime.slice(0, 5),
                })}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={17} color={colors.primary} style={styles.metaIcon} />
              <View style={styles.metaCol}>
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
            icon={(color) => <Ionicons name="navigate-outline" size={18} color={color} />}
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
                icon={(color) => (
                  <Ionicons
                    name={camp.flyer?.mimeType.startsWith('image/') ? 'image-outline' : 'download-outline'}
                    size={18}
                    color={color}
                  />
                )}
                variant="outlined"
                onPress={() => void handleOpenFlyer()}
                loading={flyerBusy}
                disabled={flyerBusy}
              />
              {!!flyerError && <Text style={styles.errorText}>{td(flyerError)}</Text>}
              {flyerPreviewUri && (
                <Image
                  source={{ uri: flyerPreviewUri }}
                  style={[styles.flyerImage, { height: flyerHeight }]}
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
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 18,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    gap: 0,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingBottom: 10,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  eyebrowWrap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyebrowIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dangerSoft,
  },
  eyebrow: {
    ...typography.label,
    color: colors.primary,
    flexShrink: 1,
  },
  closeIcon: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -8,
  },
  center: { paddingVertical: 28, alignItems: 'center', gap: 12 },
  muted: { ...typography.body, color: colors.textMuted },
  errorText: { fontSize: 13, color: colors.danger, marginTop: 4 },
  scroll: { width: '100%', flexGrow: 0, flexShrink: 1, minHeight: 0 },
  body: { gap: 12, paddingHorizontal: 4, paddingTop: 2, paddingBottom: 8 },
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
  title: { ...typography.section, color: colors.text },
  org: { ...typography.description, color: colors.textMuted },
  metaBox: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metaRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  metaIcon: { marginTop: 2 },
  metaCol: { flex: 1, minWidth: 0 },
  metaText: { fontSize: 14, fontWeight: '600', color: colors.text, flex: 1, flexShrink: 1 },
  address: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  district: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  sectionLabel: { ...typography.label, color: colors.textMuted, marginTop: 4 },
  description: { ...typography.body, lineHeight: 21, color: colors.text },
  flyerBox: { gap: 8, marginTop: 4 },
  flyerImage: {
    width: '100%',
    borderRadius: 10,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
