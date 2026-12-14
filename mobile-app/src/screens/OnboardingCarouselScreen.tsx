import React, { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AuthFooterLink } from '../components/auth/AuthLayout';
import { AppButton, AppStatusBadge } from '../components/ui';
import { borders, dimensions, radii, spacing, typography, uiColors as c } from '../theme/tokens';

interface OnboardingCarouselScreenProps {
  onComplete: () => void;
  onSignIn: () => void;
}

const slides = [
  {
    id: 1,
    tag: 'Smart Matching',
    title: 'Your donation reaches who needs it most',
    description:
      'BloodLink privately matches you with blood requests from verified hospitals near you.',
    image: require('../../assets/images/onboarding1.jpg'),
    buttonText: 'Next',
  },
  {
    id: 2,
    tag: 'Verified & Secure',
    title: 'Every request comes from a verified hospital',
    description:
      'All institutions are administrator-verified before they can create blood requests on BloodLink.',
    image: require('../../assets/images/onboarding2.jpg'),
    buttonText: 'Next',
  },
  {
    id: 3,
    tag: 'Privacy First',
    title: 'Your location is always protected',
    description:
      'Hospitals never see your exact location. Only your approximate distance and availability are shared.',
    image: require('../../assets/images/onboarding3.jpg'),
    buttonText: 'Continue',
  },
];

export const OnboardingCarouselScreen: React.FC<OnboardingCarouselScreenProps> = ({
  onComplete,
  onSignIn,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);

  const handleNext = () => {
    if (currentIndex < slides.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      onComplete();
    }
  };

  const handleBack = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const currentSlide = slides[currentIndex];

  return (
    <SafeAreaView style={s.root}>
      <StatusBar barStyle="dark-content" backgroundColor={c.surface} />
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.content}>
          <View style={s.brandRow}>
            <View style={s.brand}>
              <Image
                source={require('../../assets/images/logo.png')}
                style={s.brandLogo}
                resizeMode="contain"
                accessible={false}
              />
              <Text style={s.brandText}>BloodLink</Text>
            </View>
            {currentIndex > 0 && (
              <AppButton
                label="Back"
                variant="text"
                onPress={handleBack}
                icon={color => <Ionicons name="arrow-back" size={18} color={color} />}
              />
            )}
          </View>

          <View style={s.slideBody}>
            <View style={s.imageFrame}>
              <Image
                source={currentSlide.image}
                style={s.slideImage}
                resizeMode="cover"
                accessible={false}
              />
            </View>

            <View style={s.textBlock}>
              <AppStatusBadge label={currentSlide.tag} tone="info" />
              <Text accessibilityRole="header" style={s.title}>
                {currentSlide.title}
              </Text>
              <Text style={s.description}>{currentSlide.description}</Text>
            </View>

            <View style={s.dotsRow} accessibilityRole="tablist" accessibilityLabel="Onboarding slides">
              {slides.map((slide, index) => {
                const isActive = index === currentIndex;
                return (
                  <Pressable
                    key={slide.id}
                    onPress={() => setCurrentIndex(index)}
                    accessibilityRole="tab"
                    accessibilityLabel={`Slide ${index + 1} of ${slides.length}: ${slide.tag}`}
                    accessibilityState={{ selected: isActive }}
                    style={s.dotTouch}
                  >
                    <View style={[s.dot, isActive ? s.activeDot : s.inactiveDot]} />
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={s.actions}>
            <AppButton
              label={currentSlide.buttonText}
              variant="primary"
              onPress={handleNext}
            />
            <AuthFooterLink
              prompt="Already have an account?"
              actionLabel="Sign in"
              onPress={onSignIn}
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.surface,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.xxl,
    paddingBottom: spacing.section,
  },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: dimensions.dialog,
    alignSelf: 'center',
    justifyContent: 'space-between',
    gap: spacing.xl,
  },
  brandRow: {
    minHeight: dimensions.control + spacing.md * 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  brand: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  brandLogo: {
    width: 26,
    height: 26,
  },
  brandText: {
    ...typography.section,
    color: c.burgundy,
  },
  slideBody: {
    gap: spacing.xl,
  },
  imageFrame: {
    width: '100%',
    aspectRatio: 16 / 10,
    maxHeight: 260,
    borderRadius: radii.panel,
    overflow: 'hidden',
    backgroundColor: c.background,
    borderWidth: borders.regular,
    borderColor: c.divider,
  },
  slideImage: {
    width: '100%',
    height: '100%',
  },
  textBlock: {
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  title: {
    ...typography.title,
    color: c.text,
  },
  description: {
    ...typography.body,
    color: c.textSecondary,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dotTouch: {
    minHeight: dimensions.touch,
    minWidth: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dot: {
    height: 6,
    borderRadius: radii.pill,
  },
  activeDot: {
    width: 24,
    backgroundColor: c.crimson,
  },
  inactiveDot: {
    width: 8,
    backgroundColor: c.divider,
  },
  actions: {
    gap: spacing.sm,
    paddingTop: spacing.md,
  },
});
