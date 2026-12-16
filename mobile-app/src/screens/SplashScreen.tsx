import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthBrand, entry } from '../components/auth/AuthBrand';
import { useLanguage } from '../i18n';
import { radii, spacing, typography, uiColors as c } from '../theme/tokens';

export function SplashScreen({ onFinish }: { onFinish?: () => void }) {
  const [position] = useState(() => new Animated.Value(0));
  const { t } = useLanguage();

  useEffect(() => {
    const timer = setTimeout(() => onFinish?.(), 2500);
    return () => clearTimeout(timer);
  }, [onFinish]);

  useEffect(() => {
    const slide = (toValue: number) =>
      Animated.timing(position, {
        toValue,
        duration: 900,
        useNativeDriver: Platform.OS !== 'web',
      });
    const motion = Animated.loop(Animated.sequence([slide(48), slide(-48), slide(0)]));
    let active = true;
    function update(reduced: boolean) {
      if (!active) return;
      if (reduced) {
        motion.stop();
        position.setValue(0);
      } else motion.start();
    }
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    void AccessibilityInfo.isReduceMotionEnabled().then(update);
    return () => {
      active = false;
      listener.remove();
      motion.stop();
    };
  }, [position]);

  return (
    <SafeAreaView style={entry.root}>
      <StatusBar barStyle="light-content" />
      <Pressable
        style={s.screen}
        onPress={onFinish}
        accessibilityRole="button"
        accessibilityLabel={t('app.continueToBloodLink')}
      >
        <View style={s.center}>
          <AuthBrand />
          <View
            style={s.track}
            accessibilityRole="progressbar"
            accessibilityLabel={t('app.loadingBloodLink')}
          >
            <Animated.View style={[s.fill, { transform: [{ translateX: position }] }]} />
          </View>
        </View>
        <Text style={s.footer}>{t('app.sriLankaYear', { year: new Date().getFullYear() })}</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', overflow: 'hidden', paddingVertical: spacing.xxl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  track: {
    width: 144,
    height: 4,
    marginTop: 44,
    borderRadius: radii.pill,
    backgroundColor: '#ffffff38',
    alignItems: 'center',
  },
  fill: { width: 48, height: 4, borderRadius: radii.pill, backgroundColor: c.surface },
  footer: { ...typography.caption, color: c.soft, letterSpacing: 0.8 },
});
