import React from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dimensions, radii, shadows, spacing, typography, uiColors as c } from '../../theme/tokens';
import { useLanguage } from '../../i18n';
import { AppButton } from './AppButton';
import { useCenterModalTransition } from './AppCenterModal';

export interface AppConfirmationDialogProps {
  visible: boolean; title: string; message: string; confirmLabel: string; cancelLabel?: string;
  destructive?: boolean; loading?: boolean; error?: string;
  testID?: string;
  onConfirm: () => void; onCancel: () => void;
}
/** Controlled dialog: the caller owns the write, error and closing on success. */
export function AppConfirmationDialog({ visible, title, message, confirmLabel, cancelLabel,
  destructive = false, loading = false, error, testID, onConfirm, onCancel }: AppConfirmationDialogProps) {
  const { t } = useLanguage();
  const { mounted, hasAnimated, progress, scale } = useCenterModalTransition(visible);
  const dismiss = () => { if (!loading) onCancel(); };
  if (!mounted) return null;
  const AnimatedView = (hasAnimated ? Animated.View : View) as React.ComponentType<any>;
  return (
    <Modal visible={mounted} transparent animationType="none" statusBarTranslucent accessibilityLabel={title} onRequestClose={dismiss}>
      <SafeAreaView style={s.overlay}>
        <AnimatedView style={[s.backdrop, hasAnimated && progress ? { opacity: progress } : null]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} disabled={loading} accessible={false} focusable={false} />
        </AnimatedView>
        <KeyboardAvoidingView style={s.centerWrap} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} pointerEvents="box-none">
          <AnimatedView testID={testID} style={[s.dialog, hasAnimated && progress ? { opacity: progress, transform: [{ scale }] } : null]} accessibilityViewIsModal onAccessibilityEscape={dismiss}>
            <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
              <Text accessibilityRole="header" style={s.title}>{title}</Text>
              <Text style={s.message}>{message}</Text>
              {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
            </ScrollView>
            <View style={s.actions}>
              <AppButton label={cancelLabel ?? t('common.cancel')} variant="outlined" onPress={dismiss} disabled={loading} style={s.action} />
              <AppButton label={confirmLabel} variant={destructive ? 'destructive' : 'primary'} onPress={onConfirm} loading={loading} style={s.action} />
            </View>
          </AnimatedView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
const s = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: c.overlay },
  centerWrap: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  dialog: { width: '100%', maxWidth: dimensions.dialog, maxHeight: '90%', backgroundColor: c.surface, borderRadius: radii.panel, ...shadows.dialog, padding: spacing.xl, gap: spacing.xl },
  body: { gap: spacing.md }, title: { ...typography.section, color: c.text }, message: { ...typography.body, color: c.textSecondary },
  error: { ...typography.caption, color: c.error }, actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: { flexGrow: 1, flexBasis: 'auto' },
});
