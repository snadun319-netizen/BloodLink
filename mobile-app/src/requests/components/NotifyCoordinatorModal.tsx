// src/requests/components/NotifyCoordinatorModal.tsx
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppBottomSheet } from '../../components/ui/AppBottomSheet';
import { TranslationKey, useLanguage } from '../../i18n';
import { typography } from '../../theme/tokens';

interface NotifyCoordinatorModalProps {
  visible: boolean;
  coordinatorName?: string;
  coordinatorPhone?: string;
  onClose: () => void;
  onSubmit: (reason: string) => void;
  onCall: () => void;
}

const PRESET_REASON_KEYS: { key: TranslationKey; apiText: string }[] = [
  { key: 'coordinator.reason1', apiText: 'Running 10–15 mins late due to traffic' },
  { key: 'coordinator.reason2', apiText: 'Feeling unwell / dizziness' },
  { key: 'coordinator.reason3', apiText: 'Urgent personal emergency' },
  { key: 'coordinator.reason4', apiText: 'Arrived outside triage desk' },
];

export const NotifyCoordinatorModal: React.FC<NotifyCoordinatorModalProps> = ({
  visible,
  coordinatorName,
  coordinatorPhone = '+94 77 123 4567',
  onClose,
  onSubmit,
  onCall,
}) => {
  const { t, td } = useLanguage();
  const [selectedReason, setSelectedReason] = useState<string>(PRESET_REASON_KEYS[0].apiText);
  const [customNote, setCustomNote] = useState('');
  const displayCoordinator = coordinatorName ? td(coordinatorName) : 'Dr. Nirmal Weerasinghe';

  const handleSend = () => {
    const finalReason = customNote.trim() ? `${selectedReason} - Note: ${customNote.trim()}` : selectedReason;
    onSubmit(finalReason);
    setCustomNote('');
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel={t('requests.notifyCoordinator')}
      maxHeight="88%"
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.modalContent}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={styles.title} accessibilityRole="header">{t('requests.notifyCoordinator')}</Text>
            <Text style={styles.subtitle}>{displayCoordinator} ({coordinatorPhone})</Text>
          </View>
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel={t('coordinator.closeA11y')}
          >
            <Ionicons name="close" size={20} color="#64748B" />
          </TouchableOpacity>
        </View>

            {/* Quick Reason Options */}
            <Text style={styles.sectionLabel}>{t('coordinator.selectReasonLabel')}</Text>
            <View style={styles.reasonsList}>
              {PRESET_REASON_KEYS.map((reason) => {
                const isSelected = selectedReason === reason.apiText;
                return (
                  <TouchableOpacity
                    key={reason.key}
                    style={[styles.reasonItem, isSelected && styles.reasonItemSelected]}
                    onPress={() => setSelectedReason(reason.apiText)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.radioCircle, isSelected && styles.radioCircleSelected]}>
                      {isSelected && <View style={styles.radioInnerDot} />}
                    </View>
                    <Text style={[styles.reasonText, isSelected && styles.reasonTextSelected]}>
                      {t(reason.key)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Custom Note input */}
            <TextInput
              style={styles.textInput}
              placeholder={t('coordinator.optionalPlaceholder')}
              placeholderTextColor="#94A3B8"
              value={customNote}
              onChangeText={setCustomNote}
              maxLength={150}
            />

            {/* Actions */}
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.callButton}
                onPress={onCall}
                activeOpacity={0.8}
                accessibilityRole="button"
              >
                <Ionicons name="call" size={16} color="#961426" />
                <Text style={styles.callButtonText}>{t('coordinator.callDirect')}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.sendButton}
                onPress={handleSend}
                activeOpacity={0.85}
                accessibilityRole="button"
              >
                <Text style={styles.sendButtonText}>{t('coordinator.sendUpdate')}</Text>
              </TouchableOpacity>
            </View>
      </ScrollView>
    </AppBottomSheet>
  );
};

const styles = StyleSheet.create({
  modalContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  headerText: {
    flex: 1,
  },
  title: {
    ...typography.section,
    color: '#0F172A',
  },
  subtitle: {
    ...typography.supporting,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: {
    ...typography.eyebrow,
    color: '#475569',
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  reasonsList: {
    gap: 8,
    marginBottom: 14,
  },
  reasonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  reasonItemSelected: {
    borderColor: '#961426',
    backgroundColor: '#FDF2F4',
  },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  radioCircleSelected: {
    borderColor: '#961426',
  },
  radioInnerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#961426',
  },
  reasonText: {
    ...typography.description,
    color: '#334155',
    fontWeight: '500',
    flex: 1,
  },
  reasonTextSelected: {
    color: '#961426',
    fontWeight: '600',
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    ...typography.inputText,
    color: '#0F172A',
    marginBottom: 18,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  callButton: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#F9E4E8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  callButtonText: {
    ...typography.button,
    fontSize: 14,
    color: '#961426',
  },
  sendButton: {
    flex: 1.4,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#961426',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#961426',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  sendButtonText: {
    ...typography.button,
    fontSize: 14,
    color: '#FFFFFF',
  },
});
