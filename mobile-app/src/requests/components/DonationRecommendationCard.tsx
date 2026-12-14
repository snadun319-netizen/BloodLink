// src/requests/components/DonationRecommendationCard.tsx
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { typography } from '../../theme/tokens';

export const DonationRecommendationCard: React.FC = () => {
  return (
    <View style={styles.container}>
      <Ionicons name="heart-outline" size={22} color="#64748B" style={styles.icon} />
      <Text style={styles.text}>
        Only respond when you are available and feeling well. Blood bank staff will confirm donation eligibility.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginTop: 4,
    marginBottom: 20,
    gap: 12,
  },
  icon: {
    flexShrink: 0,
  },
  text: {
    flex: 1,
    ...typography.supporting,
    color: '#475569',
  },
});
