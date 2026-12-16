// src/requests/components/AlertRequestCard.tsx
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { typography } from '../../theme/tokens';
import { useLanguage } from '../../i18n';
import { AlertRequestItem } from '../types/requests';

interface AlertRequestCardProps {
  item: AlertRequestItem;
  onPress: (item: AlertRequestItem) => void;
}

export const AlertRequestCard: React.FC<AlertRequestCardProps> = ({ item, onPress }) => {
  const { t, td } = useLanguage();
  const isUrgent = item.isUrgent || item.type === 'urgent';
  const isScheduled = item.type === 'scheduled';
  const priorityLabel = item.priority === 'Emergency' ? t('requests.priorityEmergency') : t('requests.priorityUrgent');
  const distText = td(item.distance);

  return (
    <View style={styles.card}>
      {/* Top Tag & Time Ago Row */}
      <View style={styles.topRow}>
        <View style={[styles.tagPill, isUrgent ? styles.urgentTagPill : styles.standardTagPill]}>
          {isUrgent ? (
            <Ionicons name="alarm-outline" size={13} color="#961426" style={styles.tagIcon} />
          ) : (
            <Feather name="navigation" size={12} color="#64748B" style={styles.tagIcon} />
          )}
          <Text style={[styles.tagText, isUrgent ? styles.urgentTagText : styles.standardTagText]}>
            {isUrgent ? `${priorityLabel} · ${distText}` : distText}
          </Text>
        </View>

        <Text style={styles.timeAgoText}>{td(item.timeAgo)}</Text>
      </View>

      {/* Hospital Name */}
      <Text style={styles.hospitalName} numberOfLines={1}>
        {item.hospitalName}
      </Text>

      {/* Requirement Details Row */}
      <View style={styles.requirementRow}>
        {isScheduled ? (
          <Ionicons name="calendar-outline" size={15} color="#961426" style={styles.reqIcon} />
        ) : (
          <Ionicons name="water-outline" size={15} color="#961426" style={styles.reqIcon} />
        )}
        <Text style={styles.requirementText}>
          {item.requirementLabel
            ? td(item.requirementLabel)
            : t(item.unitsNeeded === 1 ? 'requests.unitsNeededOne' : 'requests.unitsNeededOther', {
                group: item.bloodGroup,
                count: item.unitsNeeded,
              })}
        </Text>
      </View>

      {/* Action Button */}
      {isUrgent ? (
        <TouchableOpacity
          style={styles.urgentActionButton}
          activeOpacity={0.85}
          onPress={() => onPress(item)}
          accessibilityRole="button"
          accessibilityLabel={
            item.canAccept === false
              ? t('requests.viewDetailsForA11y', { hospital: item.hospitalName })
              : t('requests.viewDetailsAndRespondA11y', { hospital: item.hospitalName })
          }
        >
          <Text style={styles.urgentActionText}>
            {item.canAccept === false ? t('requests.viewDetails') : t('requests.viewDetailsAndRespond')}
          </Text>
          <Ionicons name="arrow-forward" size={16} color="#FFFFFF" style={styles.actionArrow} />
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={styles.standardActionButton}
          activeOpacity={0.8}
          onPress={() => onPress(item)}
          accessibilityRole="button"
          accessibilityLabel={t('requests.viewDetailsForA11y', { hospital: item.hospitalName })}
        >
          <Text style={styles.standardActionText}>{t('requests.viewDetails')}</Text>
          <Ionicons name="chevron-forward" size={15} color="#475569" style={styles.actionChevron} />
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#EBF0F5',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
  },
  urgentTagPill: {
    backgroundColor: '#F9E4E8',
  },
  standardTagPill: {
    backgroundColor: '#F1F5F9',
  },
  tagIcon: {
    marginRight: 5,
  },
  tagText: {
    ...typography.badge,
    fontSize: 12,
    lineHeight: 16,
  },
  urgentTagText: {
    color: '#961426',
  },
  standardTagText: {
    color: '#475569',
  },
  timeAgoText: {
    ...typography.timestamp,
    color: '#94A3B8',
  },
  hospitalName: {
    ...typography.cardTitle,
    color: '#0F172A',
    marginBottom: 8,
  },
  requirementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  reqIcon: {
    marginRight: 6,
  },
  requirementText: {
    ...typography.description,
    fontWeight: '500',
    color: '#334155',
    flex: 1,
  },
  urgentActionButton: {
    backgroundColor: '#961426', // Crimson red
    height: 46,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#961426',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  urgentActionText: {
    ...typography.button,
    color: '#FFFFFF',
  },
  actionArrow: {
    marginLeft: 6,
  },
  standardActionButton: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    height: 44,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  standardActionText: {
    ...typography.button,
    fontSize: 14,
    color: '#334155',
  },
  actionChevron: {
    marginLeft: 4,
  },
});
