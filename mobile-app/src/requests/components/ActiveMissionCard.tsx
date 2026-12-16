// src/requests/components/ActiveMissionCard.tsx
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { typography } from '../../theme/tokens';
import { useLanguage } from '../../i18n';
import { ActiveMission } from '../types/requests';

interface ActiveMissionCardProps {
  mission: ActiveMission;
  locating: boolean;
  onDirectionsPress: () => void;
  onCoordinatorPress: () => void;
}

export const ActiveMissionCard: React.FC<ActiveMissionCardProps> = ({
  mission,
  locating,
  onDirectionsPress,
  onCoordinatorPress,
}) => {
  const { t, td } = useLanguage();
  return (
    <View style={styles.card}>
      {/* Top Header Row */}
      <View style={styles.topRow}>
        <Text style={styles.sectionSubtitle}>{t('mission.activeDispatch')}</Text>
        <View style={styles.statusBadge}>
          <View style={styles.statusDot} />
          <Text style={styles.statusBadgeText}>{td(mission.status)}</Text>
        </View>
      </View>

      {/* Hospital Title & Unit */}
      <Text style={styles.hospitalTitle}>{mission.hospitalName}</Text>
      <Text style={styles.departmentText}>{mission.unitDepartment}</Text>

      {/* Dual Info Boxes */}
      <View style={styles.infoBoxesRow}>
        {/* Left Box: Required Blood */}
        <View style={styles.requiredBox}>
          <View style={styles.requiredIconContainer}>
            <Ionicons name="water" size={16} color="#961426" />
          </View>
          <View style={styles.requiredTextCol}>
            <Text style={styles.requiredLabel}>{t('mission.required')}</Text>
            <Text style={styles.requiredValue} numberOfLines={1}>
              {t(mission.unitsNeeded === 1 ? 'mission.unitsOne' : 'mission.unitsOther', {
                group: td(mission.bloodGroup),
                count: mission.unitsNeeded,
              })}
            </Text>
          </View>
        </View>

        {/* Right Box: Arrival Time */}
        <View style={styles.arrivalBox}>
          <Text style={styles.arrivalLabel}>{t('mission.arrival')}</Text>
          <Text style={styles.arrivalValue}>{td(mission.estimatedArrival)}</Text>
        </View>
      </View>

      {/* Action Buttons Row */}
      <View style={styles.buttonsRow}>
        <TouchableOpacity
          style={styles.directionsButton}
          activeOpacity={0.85}
          onPress={onDirectionsPress}
          disabled={locating}
          accessibilityRole="button"
          accessibilityLabel={t('mission.directionsToHospitalA11y')}
        >
          <Feather name="navigation" size={15} color="#FFFFFF" style={styles.btnIcon} />
          <Text style={styles.directionsButtonText}>{locating ? t('mission.locating') : t('mission.directions')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.coordinatorButton}
          activeOpacity={0.8}
          onPress={onCoordinatorPress}
          accessibilityRole="button"
          accessibilityLabel={t('mission.callCoordinatorA11y')}
        >
          <Ionicons name="call-outline" size={16} color="#1E293B" style={styles.btnIcon} />
          <Text style={styles.coordinatorButtonText}>{t('mission.coordinator')}</Text>
        </TouchableOpacity>
      </View>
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
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionSubtitle: {
    ...typography.eyebrow,
    color: '#64748B',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 14,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
    marginRight: 5,
  },
  statusBadgeText: {
    ...typography.badge,
    fontSize: 12,
    lineHeight: 16,
    color: '#059669',
  },
  hospitalTitle: {
    ...typography.sectionHeading,
    fontSize: 18,
    lineHeight: 24,
    color: '#0F172A',
    marginBottom: 2,
  },
  departmentText: {
    ...typography.description,
    fontWeight: '500',
    color: '#64748B',
    marginBottom: 14,
  },
  infoBoxesRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  requiredBox: {
    flex: 1.45,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FDF2F4',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  requiredIconContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F9E4E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  requiredTextCol: {
    flex: 1,
  },
  requiredLabel: {
    ...typography.eyebrow,
    color: '#961426',
    marginBottom: 1,
  },
  requiredValue: {
    ...typography.label,
    fontSize: 13,
    lineHeight: 18,
    color: '#0F172A',
  },
  arrivalBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrivalLabel: {
    ...typography.eyebrow,
    color: '#64748B',
    marginBottom: 2,
  },
  arrivalValue: {
    ...typography.label,
    color: '#0F172A',
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  directionsButton: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#961426',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#961426',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  directionsButtonText: {
    ...typography.button,
    fontSize: 14,
    color: '#FFFFFF',
  },
  coordinatorButton: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coordinatorButtonText: {
    ...typography.button,
    fontSize: 14,
    color: '#1E293B',
  },
  btnIcon: {
    marginRight: 6,
  },
});
