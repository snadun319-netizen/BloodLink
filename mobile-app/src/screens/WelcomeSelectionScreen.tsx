import React from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthBrand, entry } from '../components/auth/AuthBrand';
import { AppButton } from '../components/ui';
import { spacing, typography, uiColors as c } from '../theme/tokens';

interface WelcomeSelectionScreenProps {
  onGetStarted: () => void;
  onLogIn: () => void;
}

export function WelcomeSelectionScreen({ onGetStarted, onLogIn }: WelcomeSelectionScreenProps) {
  const compact = useWindowDimensions().height < 680;
  return (
    <ScrollView
      style={entry.root}
      contentContainerStyle={entry.scroll}
      showsVerticalScrollIndicator={false}
    >
      <StatusBar barStyle="light-content" />
      <SafeAreaView edges={['top', 'left', 'right']} style={[s.hero, compact && s.compact]}>
        <AuthBrand />
      </SafeAreaView>
      <SafeAreaView edges={['bottom', 'left', 'right']} style={entry.sheet}>
        <View style={[entry.content, s.panel, compact && s.compact]}>
          <View style={[s.intro, compact && { marginBottom: spacing.xs }]}>
            <Text style={s.heading}>Give blood. Save lives.</Text>
            <Text style={s.description}>
              Find verified blood requests from hospitals and blood banks near you in Sri Lanka.
            </Text>
          </View>
          <AppButton label="Get Started" style={entry.action} onPress={onGetStarted} />
          <AppButton
            label="Log In"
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
  panel: { paddingVertical: spacing.section, gap: spacing.md },
  compact: { paddingVertical: spacing.lg },
  intro: { gap: spacing.sm, marginBottom: spacing.lg, alignItems: 'center' },
  heading: { ...typography.pageTitle, color: c.text, textAlign: 'center' },
  description: { ...typography.body, color: c.textSecondary, textAlign: 'center', maxWidth: 330 },
  outline: { borderColor: c.crimson },
});
