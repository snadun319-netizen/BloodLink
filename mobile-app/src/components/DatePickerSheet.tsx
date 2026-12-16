import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppBottomSheet } from './ui/AppBottomSheet';
import { colors } from '../theme/colors';

interface DatePickerSheetProps {
  visible?: boolean;
  children: React.ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
  confirmDisabled?: boolean;
}

export function DatePickerSheet({ visible = true, children, onCancel, onConfirm, confirmDisabled }: DatePickerSheetProps) {
  return (
    <AppBottomSheet
      visible={visible}
      onClose={onCancel}
      backgroundColor={colors.background}
      accessibilityLabel="Date of Birth"
      keyboardAvoiding={false}
    >
      <View style={styles.sheetBody}>
        <View style={styles.toolbar}>
          <TouchableOpacity style={styles.action} onPress={onCancel} accessibilityRole="button">
            <Text style={styles.cancel}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.title} accessibilityRole="header">Date of Birth</Text>
          <TouchableOpacity style={[styles.action, confirmDisabled && styles.disabled]} onPress={onConfirm} disabled={confirmDisabled} accessibilityRole="button">
            <Text style={styles.done}>Done</Text>
          </TouchableOpacity>
        </View>
        {children}
      </View>
    </AppBottomSheet>
  );
}

const styles = StyleSheet.create({
  sheetBody: { paddingBottom: 12 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 4 },
  action: { minWidth: 64, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  cancel: { fontSize: 15, color: colors.textSecondary },
  done: { fontSize: 15, fontWeight: '700', color: colors.primary },
  disabled: { opacity: 0.4 },
});
