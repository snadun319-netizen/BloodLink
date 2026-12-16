import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { CheckIcon } from './Icons';
import { useLanguage } from '../i18n';
import { colors } from '../theme/colors';

interface PasswordRecoveryStepsProps {
  currentStep: 1 | 2 | 3;
}

export const PasswordRecoverySteps: React.FC<PasswordRecoveryStepsProps> = ({ currentStep }) => {
  const { t } = useLanguage();
  const steps = [
    {
      stepNum: 1,
      titleDone: t('reset.steps.s1DoneTitle'),
      descDone: currentStep === 3 ? t('reset.steps.s1DoneDesc3') : t('reset.steps.s1DoneDesc'),
      titleActive: t('reset.steps.s1ActiveTitle'),
      descActive: t('reset.steps.s1ActiveDesc'),
    },
    {
      stepNum: 2,
      titleDone: t('reset.steps.s2DoneTitle'),
      descDone: t('reset.steps.s2DoneDesc'),
      titleActive: t('reset.steps.s2ActiveTitle'),
      descActive: t('reset.steps.s2ActiveDesc'),
      titlePending: t('reset.steps.s2PendingTitle'),
      descPending: t('reset.steps.s2PendingDesc'),
    },
    {
      stepNum: 3,
      titleActive: t('reset.steps.s3Title'),
      descActive: currentStep === 3 ? t('reset.steps.s3ActiveDesc3') : t('reset.steps.s3ActiveDesc'),
      titlePending: t('reset.steps.s3Title'),
      descPending: t('reset.steps.s3PendingDesc'),
    },
  ];

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{t('reset.steps.heading')}</Text>
      <View style={styles.stepsContainer}>
        {steps.map((item, index) => {
          const isDone = item.stepNum < currentStep;
          const isActive = item.stepNum === currentStep;
          const isPending = item.stepNum > currentStep;
          const isLast = index === steps.length - 1;

          let title = '';
          let desc = '';
          if (isDone) {
            title = item.titleDone || '';
            desc = item.descDone || '';
          } else if (isActive) {
            title = item.titleActive;
            desc = item.descActive;
          } else {
            title = item.titlePending || item.titleActive;
            desc = item.descPending || item.descActive;
          }

          return (
            <View key={item.stepNum} style={styles.stepRow}>
              {/* Left indicator column with line */}
              <View style={styles.indicatorColumn}>
                <View
                  style={[
                    styles.circle,
                    isDone && styles.circleDone,
                    isActive && styles.circleActive,
                    isPending && styles.circlePending,
                  ]}
                >
                  {isDone ? (
                    <CheckIcon size={12} color="#FFFFFF" strokeWidth={2.6} />
                  ) : (
                    <Text
                      style={[
                        styles.circleText,
                        isActive && styles.circleTextActive,
                        isPending && styles.circleTextPending,
                      ]}
                    >
                      {item.stepNum}
                    </Text>
                  )}
                </View>
                {!isLast && <View style={[styles.connectingLine, isDone && styles.connectingLineDone]} />}
              </View>

              {/* Step info */}
              <View style={[styles.textColumn, !isLast && { paddingBottom: 18 }]}>
                <Text style={[styles.stepTitle, isActive && styles.stepTitleActive, isDone && styles.stepTitleDone]}>
                  {title}
                </Text>
                <Text style={styles.stepDesc}>{desc}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    marginVertical: 12,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 14,
  },
  stepsContainer: {
    paddingLeft: 4,
  },
  stepRow: {
    flexDirection: 'row',
  },
  indicatorColumn: {
    alignItems: 'center',
    width: 24,
    marginRight: 12,
  },
  circle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  circleDone: {
    backgroundColor: '#10B981',
  },
  circleActive: {
    backgroundColor: colors.primary,
  },
  circlePending: {
    backgroundColor: '#E2E8F0',
  },
  circleText: {
    fontSize: 11,
    fontWeight: '700',
  },
  circleTextActive: {
    color: '#FFFFFF',
  },
  circleTextPending: {
    color: '#64748B',
  },
  connectingLine: {
    width: 1.5,
    flex: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 3,
  },
  connectingLineDone: {
    backgroundColor: '#10B981',
  },
  textColumn: {
    flex: 1,
    justifyContent: 'flex-start',
  },
  stepTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 2,
  },
  stepTitleActive: {
    color: colors.primary,
  },
  stepTitleDone: {
    color: '#1E293B',
  },
  stepDesc: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
  },
});
