// src/requests/components/MissionProgressCard.tsx
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../../i18n';
import { typography } from '../../theme/tokens';
import { MissionStep } from '../types/requests';

interface MissionProgressCardProps {
  steps?: MissionStep[];
}

export const MissionProgressCard: React.FC<MissionProgressCardProps> = ({ steps }) => {
  const { t, td } = useLanguage();
  const s1 = steps?.[0];
  const s2 = steps?.[1];
  const s3 = steps?.[2];
  return (
    <View style={styles.card}>
      <Text style={styles.sectionSubtitle}>{t('mission.progressHeading')}</Text>

      <View style={styles.timelineContainer}>
        {/* Step 1: Accepted Request */}
        <View style={styles.stepRow}>
          <View style={styles.iconColumn}>
            <View style={styles.completedIconContainer}>
              <Ionicons name="checkmark" size={14} color="#059669" />
            </View>
            <View style={styles.activeLine} />
          </View>

          <View style={styles.contentRow}>
            <Text style={styles.stepTitleCompleted}>{s1?.title ? td(s1.title) : t('mission.step1Title')}</Text>
            <Text style={styles.stepTime}>{s1?.time || '14:10'}</Text>
          </View>
        </View>

        {/* Step 2: En Route to Hospital */}
        <View style={styles.stepRow}>
          <View style={styles.iconColumn}>
            <View style={styles.inProgressTargetCircle}>
              <View style={styles.inProgressInnerDot} />
            </View>
            <View style={styles.upcomingLine} />
          </View>

          <View style={styles.contentRow}>
            <Text style={styles.stepTitleInProgress}>{s2?.title ? td(s2.title) : t('mission.step2Title')}</Text>
            <View style={styles.inProgressBadge}>
              <Text style={styles.inProgressBadgeText}>{s2?.badgeText ? td(s2.badgeText) : t('mission.step2Badge')}</Text>
            </View>
          </View>
        </View>

        {/* Step 3: Arrive & Donate */}
        <View style={styles.stepRowLast}>
          <View style={styles.iconColumn}>
            <View style={styles.upcomingIconContainer}>
              <Ionicons name="add" size={14} color="#94A3B8" />
            </View>
          </View>

          <View style={styles.contentRow}>
            <Text style={styles.stepTitleUpcoming}>{s3?.title ? td(s3.title) : t('mission.step3Title')}</Text>
            <Text style={styles.stepUpcomingText}>{s3?.badgeText ? td(s3.badgeText) : t('mission.step3Badge')}</Text>
          </View>
        </View>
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
  sectionSubtitle: {
    ...typography.eyebrow,
    color: '#64748B',
    marginBottom: 16,
  },
  timelineContainer: {
    paddingLeft: 4,
    paddingRight: 4,
  },
  stepRow: {
    flexDirection: 'row',
  },
  stepRowLast: {
    flexDirection: 'row',
  },
  iconColumn: {
    alignItems: 'center',
    width: 26,
    marginRight: 14,
  },
  completedIconContainer: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeLine: {
    width: 2,
    height: 28,
    backgroundColor: '#34D399',
    marginVertical: 2,
  },
  inProgressTargetCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#961426',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inProgressInnerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  upcomingLine: {
    width: 2,
    height: 28,
    backgroundColor: '#E2E8F0',
    marginVertical: 2,
  },
  upcomingIconContainer: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  contentRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 1,
  },
  stepTitleCompleted: {
    ...typography.label,
    color: '#0F172A',
  },
  stepTime: {
    ...typography.supporting,
    color: '#64748B',
  },
  stepTitleInProgress: {
    ...typography.label,
    color: '#961426',
  },
  inProgressBadge: {
    backgroundColor: '#F9E4E8',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  inProgressBadgeText: {
    ...typography.badge,
    color: '#961426',
  },
  stepTitleUpcoming: {
    ...typography.label,
    fontWeight: '500',
    color: '#64748B',
  },
  stepUpcomingText: {
    ...typography.supporting,
    color: '#94A3B8',
  },
});
