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
import { LanguageTogglePill, TranslationKey, useLanguage } from '../i18n';
import { borders, dimensions, radii, spacing, typography, uiColors as c } from '../theme/tokens';

interface OnboardingCarouselScreenProps {
  onComplete: () => void;
  onSignIn: () => void;
}

const slideConfigs: {
  id: number;
  tagKey: TranslationKey;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  image: any;
  buttonKey: TranslationKey;
}[] = [
  {
    id: 1,
    tagKey: 'onboarding.slide1.tag',
    titleKey: 'onboarding.slide1.title',
    descriptionKey: 'onboarding.slide1.description',
    image: require('../../assets/images/onboarding1.jpg'),
    buttonKey: 'common.next',
  },
  {
    id: 2,
    tagKey: 'onboarding.slide2.tag',
    titleKey: 'onboarding.slide2.title',
    descriptionKey: 'onboarding.slide2.description',
    image: require('../../assets/images/onboarding2.jpg'),
    buttonKey: 'common.next',
  },
  {
    id: 3,
    tagKey: 'onboarding.slide3.tag',
    titleKey: 'onboarding.slide3.title',
    descriptionKey: 'onboarding.slide3.description',
    image: require('../../assets/images/onboarding3.jpg'),
    buttonKey: 'common.continue',
  },
];

export const OnboardingCarouselScreen: React.FC<OnboardingCarouselScreenProps> = ({
  onComplete,
  onSignIn,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const { t } = useLanguage();
  const slides = slideConfigs.map((cfg) => ({
    id: cfg.id,
    tag: t(cfg.tagKey),
    title: t(cfg.titleKey),
    description: t(cfg.descriptionKey),
    image: cfg.image,
    buttonText: t(cfg.buttonKey),
  }));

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
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <LanguageTogglePill tone="surface" />
              {currentIndex > 0 && (
                <AppButton
                  label={t('common.back')}
                  variant="text"
                  onPress={handleBack}
                  icon={color => <Ionicons name="arrow-back" size={18} color={color} />}
                />
              )}
            </View>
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

            <View style={s.dotsRow} accessibilityRole="tablist" accessibilityLabel={t('onboarding.slidesLabel')}>
              {slides.map((slide, index) => {
                const isActive = index === currentIndex;
                return (
                  <Pressable
                    key={slide.id}
                    onPress={() => setCurrentIndex(index)}
                    accessibilityRole="tab"
                    accessibilityLabel={t('onboarding.slideTabLabel', { index: index + 1, total: slides.length, tag: slide.tag })}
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
              prompt={t('onboarding.alreadyHaveAccount')}
              actionLabel={t('common.signIn')}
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
