import React from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '../ui';
import { StepIndicator } from '../StepIndicator';
import { LanguageTogglePill, useLanguage } from '../../i18n';
import { borders, dimensions, radii, spacing, typography, uiColors as c } from '../../theme/tokens';

export function AuthLayout({ title, description, onBack, step, totalSteps = 4, children }: {
  title: string; description: string; onBack?: () => void; step?: number; totalSteps?: number; children: React.ReactNode;
}) {
  const { t } = useLanguage();
  return <SafeAreaView style={s.root}>
    <StatusBar barStyle="dark-content" backgroundColor={c.surface} />
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.scroll}>
        <View style={s.content}>
          <View style={s.brandRow}>
            <View style={s.brand}>
              <Image
                source={require('../../../assets/images/logo.png')}
                style={s.brandLogo}
                resizeMode="contain"
                accessible={false}
              />
              <Text style={s.brandText}>BloodLink</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <LanguageTogglePill tone="surface" />
              {onBack && <AppButton
                label={t('common.back')}
                variant="text"
                onPress={onBack}
                icon={color => <Ionicons name="arrow-back" size={18} color={color} />} />}
            </View>
          </View>
          <View style={s.heading}>
            <Text accessibilityRole="header" style={s.title}>{title}</Text>
            <Text style={s.description}>{description}</Text>
          </View>
          {step !== undefined && <StepIndicator currentStep={step} totalSteps={totalSteps} />}
          <View style={s.form}>{children}</View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
export function AuthError({ message }: { message?: string | null }) {
  return message ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.error}>{message}</Text> : null;
}
export function AuthFooterLink({ prompt, actionLabel, onPress, disabled }: {
  prompt: string; actionLabel: string; onPress: () => void; disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${prompt} ${actionLabel}`}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [s.footerLink, disabled && s.footerLinkDisabled, pressed && !disabled && { opacity: 0.7 }]}
    >
      <Text style={s.footerPrompt}>{prompt}</Text>
      <Text style={s.footerAction}>{actionLabel}</Text>
    </Pressable>
  );
}
export const authStyles = StyleSheet.create({
  text: { ...typography.body, color: c.textSecondary },
  label: { ...typography.label, color: c.text },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexWrap: 'wrap' },
  section: { borderTopWidth: borders.regular, borderColor: c.divider, paddingTop: spacing.xl, gap: spacing.md },
});
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.surface },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.xxl, paddingBottom: spacing.section },
  content: { width: '100%', maxWidth: dimensions.dialog, alignSelf: 'center' },
  brandRow: { minHeight: dimensions.control + spacing.md * 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.md, marginBottom: spacing.xxl },
  brand: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  brandLogo: { width: 26, height: 26 },
  brandText: { ...typography.section, color: c.burgundy },
  heading: { gap: spacing.sm, marginBottom: spacing.lg },
  title: { ...typography.title, color: c.text },
  description: { ...typography.body, color: c.textSecondary },
  form: { gap: spacing.xl, paddingTop: spacing.lg },
  error: { ...typography.label, color: c.error, backgroundColor: c.errorSoft, padding: spacing.md, borderRadius: radii.small },
  footerLink: { minHeight: dimensions.touch, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: spacing.xs },
  footerLinkDisabled: { opacity: 0.5 },
  footerPrompt: { ...typography.label, fontWeight: '500', color: c.text },
  footerAction: { ...typography.label, color: c.crimson },
});
