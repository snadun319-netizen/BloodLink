import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dimensions, radii, shadows, spacing, typography, uiColors as c } from '../../theme/tokens';
import { AppButton } from './AppButton';

export interface AppConfirmationDialogProps {
  visible: boolean; title: string; message: string; confirmLabel: string; cancelLabel?: string;
  destructive?: boolean; loading?: boolean; error?: string;
  testID?: string;
  onConfirm: () => void; onCancel: () => void;
}
/** Controlled dialog: the caller owns the write, error and closing on success. */
export function AppConfirmationDialog({ visible, title, message, confirmLabel, cancelLabel = 'Cancel',
  destructive = false, loading = false, error, testID, onConfirm, onCancel }: AppConfirmationDialogProps) {
  const dismiss = () => { if (!loading) onCancel(); };
  return <Modal visible={visible} transparent animationType="none" accessibilityLabel={title} onRequestClose={dismiss}>
    <SafeAreaView style={s.overlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} disabled={loading} accessible={false} focusable={false} />
      <View testID={testID} style={s.dialog} accessibilityViewIsModal onAccessibilityEscape={dismiss}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={s.title}>{title}</Text><Text style={s.message}>{message}</Text>
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        </ScrollView>
        <View style={s.actions}>
          <AppButton label={cancelLabel} variant="outlined" onPress={dismiss} disabled={loading} style={s.action} />
          <AppButton label={confirmLabel} variant={destructive ? 'destructive' : 'primary'} onPress={onConfirm} loading={loading} style={s.action} />
        </View>
      </View>
    </SafeAreaView>
  </Modal>;
}
const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: c.overlay, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  dialog: { width: '100%', maxWidth: dimensions.dialog, maxHeight: '90%', backgroundColor: c.surface, borderRadius: radii.panel, ...shadows.dialog, padding: spacing.xl, gap: spacing.xl },
  body: { gap: spacing.md }, title: { ...typography.section, color: c.text }, message: { ...typography.body, color: c.textSecondary },
  error: { ...typography.caption, color: c.error }, actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: { flexGrow: 1, flexBasis: 'auto' },
});
