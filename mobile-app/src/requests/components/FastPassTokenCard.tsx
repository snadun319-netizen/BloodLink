// src/requests/components/FastPassTokenCard.tsx
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../../i18n';
import { typography } from '../../theme/tokens';

interface FastPassTokenCardProps {
  token?: string;
}

export const FastPassTokenCard: React.FC<FastPassTokenCardProps> = ({ token = '#BL - 8921' }) => {
  const { t } = useLanguage();
  const handlePress = () => {
    Alert.alert(
      t('mission.fastPassAlertTitle'),
      t('mission.fastPassAlertBody', { token }),
      [{ text: t('common.close') }]
    );
  };

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={t('mission.fastPassA11y', { token })}
    >
      <View style={styles.qrContainer}>
        <Ionicons name="qr-code-outline" size={26} color="#334155" />
      </View>

      <View style={styles.textContainer}>
        <Text style={styles.tokenLabel}>{t('mission.fastPassLabel')}</Text>
        <Text style={styles.tokenCode}>{token}</Text>
        <Text style={styles.tokenHint}>{t('mission.fastPassHint')}</Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#EBF0F5',
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  qrContainer: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  textContainer: {
    flex: 1,
  },
  tokenLabel: {
    ...typography.eyebrow,
    color: '#64748B',
  },
  tokenCode: {
    ...typography.sectionHeading,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: 0.4,
    marginVertical: 2,
  },
  tokenHint: {
    ...typography.supporting,
    color: '#64748B',
  },
});
