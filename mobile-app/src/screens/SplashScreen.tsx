import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Image,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { borders, dimensions, radii, spacing, typography, uiColors as c } from '../theme/tokens';

interface SplashScreenProps {
  onFinish?: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const progressAnim = useRef(new Animated.Value(0.15)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const progress = Animated.timing(progressAnim, {
      toValue: 0.85,
      duration: 1800,
      useNativeDriver: false,
    });
    progress.start();

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.03,
          duration: 1000,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    pulse.start();

    const timer = setTimeout(() => {
      if (onFinish) onFinish();
    }, 2500);

    return () => {
      clearTimeout(timer);
      progress.stop();
      pulse.stop();
    };
  }, [onFinish, progressAnim, pulseAnim]);

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <SafeAreaView style={s.root}>
      <StatusBar barStyle="dark-content" backgroundColor={c.surface} />
      <Pressable
        style={s.pressable}
        onPress={onFinish}
        accessibilityRole="button"
        accessibilityLabel="Continue to BloodLink"
      >
        <View style={s.content}>
          <View style={s.center}>
            <Animated.View style={[s.logoCard, { transform: [{ scale: pulseAnim }] }]}>
              <Image
                source={require('../../assets/images/logo.png')}
                style={s.logoImage}
                resizeMode="contain"
                accessible={false}
              />
            </Animated.View>

            <Text accessibilityRole="header" style={s.appName}>BloodLink</Text>
            <Text style={s.tagline}>Smart blood donation</Text>

            <View
              style={s.progressTrack}
              accessibilityRole="progressbar"
              accessibilityLabel="Loading BloodLink"
            >
              <Animated.View style={[s.progressFill, { width: progressWidth }]} />
            </View>
          </View>

          <View style={s.footer}>
            <Text style={s.footerText}>Sri Lanka</Text>
          </View>
        </View>
      </Pressable>
    </SafeAreaView>
  );
};

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.surface,
  },
  pressable: {
    flex: 1,
  },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: dimensions.dialog,
    alignSelf: 'center',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.xxl,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
  },
  logoCard: {
    width: 88,
    height: 88,
    borderRadius: radii.panel,
    backgroundColor: c.soft,
    borderWidth: borders.regular,
    borderColor: c.divider,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  logoImage: {
    width: 52,
    height: 52,
  },
  appName: {
    ...typography.title,
    color: c.burgundy,
  },
  tagline: {
    ...typography.body,
    color: c.textSecondary,
    marginBottom: spacing.xl,
  },
  progressTrack: {
    width: 160,
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: c.divider,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: c.crimson,
    borderRadius: radii.pill,
  },
  footer: {
    paddingBottom: spacing.sm,
  },
  footerText: {
    ...typography.caption,
    color: c.textSecondary,
  },
});
