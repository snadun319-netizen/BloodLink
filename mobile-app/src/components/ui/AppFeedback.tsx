import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { dimensions, spacing, typography, uiColors as c } from '../../theme/tokens';
import { AppButton } from './AppButton';

interface FeedbackProps { title: string; message?: string }
export function AppLoadingState({ label = 'Loading...' }: { label?: string }) {
  return <View style={s.container} accessibilityLiveRegion="polite"><ActivityIndicator color={c.burgundy} accessibilityLabel={label} /><Text style={s.message}>{label}</Text></View>;
}
export function AppEmptyState({ title, message, icon }: FeedbackProps & { icon?: React.ReactNode }) {
  return <View style={s.container}>
    <View accessible={false}>{icon ?? <Ionicons name="file-tray-outline" size={dimensions.icon} color={c.burgundy} />}</View>
    <Text style={s.title}>{title}</Text>{!!message && <Text style={s.message}>{message}</Text>}
  </View>;
}
export function AppErrorState({ title, message, onRetry, retryLabel = 'Try again', retrying = false }: FeedbackProps & { onRetry?: () => void; retryLabel?: string; retrying?: boolean }) {
  return <View style={s.container}><Ionicons name="cloud-offline-outline" size={dimensions.icon} color={c.error} accessible={false} />
    <Text accessibilityRole="alert" style={s.title}>{title}</Text>{!!message && <Text style={s.message}>{message}</Text>}
    {onRetry && <AppButton label={retryLabel} onPress={onRetry} loading={retrying} variant="outlined" />}
  </View>;
}
const s = StyleSheet.create({ container: { alignItems: 'center', justifyContent: 'center', padding: spacing.xxl, gap: spacing.md },
  title: { ...typography.section, color: c.text, textAlign: 'center' }, message: { ...typography.body, color: c.textSecondary, textAlign: 'center' } });
