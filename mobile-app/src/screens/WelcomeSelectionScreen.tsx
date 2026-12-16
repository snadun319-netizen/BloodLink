import React from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthBrand, entry } from '../components/auth/AuthBrand';
import { AppButton } from '../components/ui';
import { LanguageTogglePill, useLanguage } from '../i18n';
import { spacing, typography, uiColors as c } from '../theme/tokens';

interface WelcomeSelectionScreenProps {
  onGetStarted: () => void;
  onLogIn: () => void;
}

export function WelcomeSelectionScreen({ onGetStarted, onLogIn }: WelcomeSelectionScreenProps) {
  const compact = useWindowDimensions().height < 680;
  const { t } = useLanguage();
  return (
    <ScrollView
      style={entry.root}
      contentContainerStyle={entry.scroll}
      showsVerticalScrollIndicator={false}
    >
      <StatusBar barStyle="light-content" />
      <SafeAreaView edges={['top', 'left', 'right']} style={[s.hero, compact && s.compact]}>
        <View style={s.langCorner}>
          <LanguageTogglePill tone="light" />
        </View>
        <AuthBrand />
      </SafeAreaView>
      <SafeAreaView edges={['bottom', 'left', 'right']} style={entry.sheet}>
        <View style={[entry.content, s.panel, compact && s.compact]}>
          <View style={[s.intro, compact && { marginBottom: spacing.xs }]}>
            <Text style={s.heading}>{t('welcome.heading')}</Text>
            <Text style={s.description}>
              {t('welcome.description')}
            </Text>
          </View>
          <AppButton label={t('welcome.getStarted')} style={entry.action} onPress={onGetStarted} />
          <AppButton
            label={t('welcome.logIn')}
            style={[entry.action, s.outline]}
            variant="outlined"
            onPress={onLogIn}
          />
        </View>
      </SafeAreaView>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  hero: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.section,
    overflow: 'hidden',
  },
  langCorner: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.lg,
    zIndex: 10,
  },
  panel: { paddingVertical: spacing.section, gap: spacing.md },
  compact: { paddingVertical: spacing.lg },
  intro: { gap: spacing.sm, marginBottom: spacing.lg, alignItems: 'center' },
  heading: { ...typography.pageTitle, color: c.text, textAlign: 'center' },
  description: { ...typography.body, color: c.textSecondary, textAlign: 'center', maxWidth: 330 },
  outline: { borderColor: c.crimson },
});
