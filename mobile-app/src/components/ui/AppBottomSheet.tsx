import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Dimensions,
  Easing,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { radii, uiColors as c } from '../../theme/tokens';

export interface AppBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  dismissOnBackdropPress?: boolean;
  swipeToDismiss?: boolean;
  busy?: boolean;
  showHandle?: boolean;
  maxHeight?: number | `${number}%`;
  backgroundColor?: string;
  accessibilityLabel?: string;
  sheetStyle?: StyleProp<ViewStyle>;
  keyboardAvoiding?: boolean;
  children: React.ReactNode;
}

const ENTER_DURATION = 290;
const EXIT_DURATION = 220;

export function AppBottomSheet({
  visible,
  onClose,
  dismissOnBackdropPress = true,
  swipeToDismiss = true,
  busy = false,
  showHandle = true,
  maxHeight = '90%',
  backgroundColor = c.surface,
  accessibilityLabel,
  sheetStyle,
  keyboardAvoiding = true,
  children,
}: AppBottomSheetProps) {
  const screenHeight =
    typeof Dimensions?.get === 'function' ? Dimensions.get('window').height || 640 : 640;
  const hiddenOffset = Math.min(Math.max(screenHeight * 0.65, 360), 680);

  const [mounted, setMounted] = useState(visible);
  const [reduceMotion, setReduceMotion] = useState(false);

  const backdropOpacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const translateY = useRef(new Animated.Value(visible ? 0 : hiddenOffset)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);
  const busyRef = useRef(busy);
  const onCloseRef = useRef(onClose);
  busyRef.current = busy;
  onCloseRef.current = onClose;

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
    const useNativeDriver = Platform.OS !== 'web';
    animRef.current?.stop();

    if (visible) {
      setMounted(true);
      if (reduceMotion) {
        translateY.setValue(0);
        backdropOpacity.setValue(0);
        const anim = Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 160,
          useNativeDriver,
        });
        animRef.current = anim;
        anim.start();
      } else {
        translateY.setValue(hiddenOffset);
        backdropOpacity.setValue(0);
        const anim = Animated.parallel([
          Animated.timing(backdropOpacity, {
            toValue: 1,
            duration: ENTER_DURATION,
            easing: Easing.out(Easing.cubic),
            useNativeDriver,
          }),
          Animated.timing(translateY, {
            toValue: 0,
            duration: ENTER_DURATION,
            easing: Easing.out(Easing.cubic),
            useNativeDriver,
          }),
        ]);
        animRef.current = anim;
        anim.start();
      }
      return;
    }

    if (!mounted) return;

    const anim = reduceMotion
      ? Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 140,
          useNativeDriver,
        })
      : Animated.parallel([
          Animated.timing(backdropOpacity, {
            toValue: 0,
            duration: EXIT_DURATION,
            easing: Easing.in(Easing.cubic),
            useNativeDriver,
          }),
          Animated.timing(translateY, {
            toValue: hiddenOffset,
            duration: EXIT_DURATION,
            easing: Easing.in(Easing.cubic),
            useNativeDriver,
          }),
        ]);
    animRef.current = anim;
    anim.start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, mounted, reduceMotion, hiddenOffset, backdropOpacity, translateY]);

  useEffect(() => {
    return () => {
      animRef.current?.stop();
    };
  }, []);

  const panResponder = useMemo(() => {
    if (!PanResponder?.create) return null;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) =>
        swipeToDismiss && !busyRef.current && g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) {
          translateY.setValue(g.dy);
          const ratio = Math.max(0.15, 1 - g.dy / 360);
          backdropOpacity.setValue(ratio);
        }
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 80 || g.vy > 0.7) {
          if (!busyRef.current) onCloseRef.current();
          return;
        }
        const useNativeDriver = Platform.OS !== 'web';
        Animated.parallel([
          Animated.spring(translateY, {
            toValue: 0,
            damping: 22,
            stiffness: 260,
            mass: 0.9,
            useNativeDriver,
          }),
          Animated.timing(backdropOpacity, {
            toValue: 1,
            duration: 160,
            useNativeDriver,
          }),
        ]).start();
      },
    });
  }, [swipeToDismiss, translateY, backdropOpacity]);

  const handleRequestClose = () => {
    if (!busy) onClose();
  };

  if (!mounted) return null;

  const sheetBody = (
    <Animated.View
      accessibilityViewIsModal
      onAccessibilityEscape={handleRequestClose}
      style={[
        s.sheet,
        { backgroundColor, maxHeight, transform: [{ translateY }] },
        sheetStyle,
      ]}
    >
      {showHandle && (
        <View
          style={s.handleTouchArea}
          {...(panResponder ? panResponder.panHandlers : {})}
          accessible={false}
        >
          <View style={s.handleBar} />
        </View>
      )}
      <SafeAreaView edges={['bottom', 'left', 'right']} style={s.safeInner}>
        {children}
      </SafeAreaView>
    </Animated.View>
  );

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      accessibilityLabel={accessibilityLabel}
      onRequestClose={handleRequestClose}
    >
      <View style={s.root}>
        <Animated.View
          style={[s.backdrop, { opacity: backdropOpacity }]}
          pointerEvents="auto"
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
        </Animated.View>

        {keyboardAvoiding ? (
          <KeyboardAvoidingView
            style={s.keyboardContainer}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            pointerEvents="box-none"
          >
            {sheetBody}
          </KeyboardAvoidingView>
        ) : (
          <View style={s.keyboardContainer} pointerEvents="box-none">
            {sheetBody}
          </View>
        )}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: c.overlay,
  },
  keyboardContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 16,
  },
  handleTouchArea: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#CBD5E1',
  },
  safeInner: {
    width: '100%',
    flexShrink: 1,
  },
});
