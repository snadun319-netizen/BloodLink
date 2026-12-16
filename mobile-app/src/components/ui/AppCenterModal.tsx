import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dimensions, radii, shadows, spacing, uiColors as c } from '../../theme/tokens';

export interface AppCenterModalProps {
  visible: boolean;
  onClose: () => void;
  dismissOnBackdropPress?: boolean;
  busy?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  cardStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

const ENTER_DURATION = 220;
const EXIT_DURATION = 180;

export function useCenterModalTransition(visible: boolean) {
  const [mounted, setMounted] = useState(visible);
  const [reduceMotion, setReduceMotion] = useState(false);

  const hasAnimated = typeof Animated?.Value === 'function';
  const progress = useRef(hasAnimated ? new Animated.Value(visible ? 1 : 0) : null).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    let active = true;
    AccessibilityInfo?.isReduceMotionEnabled?.()
      .then((enabled) => {
        if (active) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {});
    const sub = AccessibilityInfo?.addEventListener?.('reduceMotionChanged', (enabled) => {
      setReduceMotion(Boolean(enabled));
    });
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);

  useEffect(() => {
    if (!hasAnimated || !progress) {
      setMounted(visible);
      return;
    }
    const useNativeDriver = Platform.OS !== 'web';
    animRef.current?.stop();

    if (visible) {
      setMounted(true);
      progress.setValue(0);
      const anim = Animated.timing(progress, {
        toValue: 1,
        duration: reduceMotion ? 120 : ENTER_DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      });
      animRef.current = anim;
      anim.start();
      return;
    }

    if (!mounted) return;
    const anim = Animated.timing(progress, {
      toValue: 0,
      duration: reduceMotion ? 100 : EXIT_DURATION,
      easing: Easing.in(Easing.cubic),
      useNativeDriver,
    });
    animRef.current = anim;
    anim.start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, mounted, reduceMotion, hasAnimated, progress]);

  useEffect(() => {
    return () => {
      animRef.current?.stop();
    };
  }, []);

  const scale =
    hasAnimated && progress && !reduceMotion
      ? progress.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] })
      : 1;

  return { mounted, hasAnimated, progress, scale };
}

export function AppCenterModal({
  visible,
  onClose,
  dismissOnBackdropPress = true,
  busy = false,
  accessibilityLabel,
  testID,
  cardStyle,
  children,
}: AppCenterModalProps) {
  const { mounted, hasAnimated, progress, scale } = useCenterModalTransition(visible);

  const dismiss = () => {
    if (!busy) onClose();
  };

  if (!mounted) return null;

  const AnimatedView = (hasAnimated ? Animated.View : View) as React.ComponentType<any>;

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      accessibilityLabel={accessibilityLabel}
      onRequestClose={dismiss}
    >
      <SafeAreaView style={s.overlay}>
        <AnimatedView
          style={[s.backdrop, hasAnimated && progress ? { opacity: progress } : null]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (dismissOnBackdropPress && !busy) onClose();
            }}
            disabled={!dismissOnBackdropPress || busy}
            accessible={false}
            focusable={false}
          />
        </AnimatedView>
        <KeyboardAvoidingView
          style={s.centerWrap}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          pointerEvents="box-none"
        >
          <AnimatedView
            testID={testID}
            accessibilityViewIsModal
            onAccessibilityEscape={dismiss}
            style={[
              s.card,
              hasAnimated && progress
                ? { opacity: progress, transform: [{ scale }] }
                : null,
              cardStyle,
            ]}
          >
            {children}
          </AnimatedView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: c.overlay,
  },
  centerWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxWidth: dimensions.dialog,
    maxHeight: '90%',
    backgroundColor: c.surface,
    borderRadius: radii.panel,
    ...shadows.dialog,
    padding: spacing.xl,
    gap: spacing.xl,
  },
});
