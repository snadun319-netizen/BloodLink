// src/requests/components/RequestsHeader.tsx
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { typography } from '../../theme/tokens';
import { useLanguage } from '../../i18n';

interface RequestsHeaderProps {
  initials?: string;
  onAvatarPress?: () => void;
}

export const RequestsHeader: React.FC<RequestsHeaderProps> = ({
  initials = 'KP',
  onAvatarPress,
}) => {
  const { t } = useLanguage();
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('requests.title')}</Text>
      <TouchableOpacity
        style={styles.avatarButton}
        activeOpacity={0.8}
        onPress={onAvatarPress}
        accessibilityRole="button"
        accessibilityLabel={t('requests.userProfileA11y', { initials })}
      >
        <Text style={styles.avatarText}>{initials}</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: '#FFFFFF',
  },
  title: {
    ...typography.pageTitle,
    color: '#0F172A',
  },
  avatarButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#961426',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#961426',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  avatarText: {
    ...typography.label,
    color: '#FFFFFF',
  },
});
