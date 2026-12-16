import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radii, spacing, typography, uiColors as c } from '../theme/tokens';
import { useLanguage } from './LanguageContext';
import { AppLanguage, LANGUAGE_LABELS } from './translations';

export function LanguageTogglePill({
  tone = 'surface',
}: {
  tone?: 'light' | 'surface';
}) {
  const { language, toggleLanguage, t } = useLanguage();
  const nextLabel = language === 'en' ? 'සිංහල' : 'English';
  const currentName = LANGUAGE_LABELS[language].native;
  const isLight = tone === 'light';

  return (
    <Pressable
      onPress={() => void toggleLanguage()}
      accessibilityRole="button"
      accessibilityLabel={t('lang.switchAccessibility', { current: currentName })}
      hitSlop={6}
      style={({ pressed }) => [
        s.pill,
        isLight ? s.pillLight : s.pillSurface,
        pressed && { opacity: 0.75 },
      ]}
    >
      <Ionicons
        name="language-outline"
        size={15}
        color={isLight ? '#FFFFFF' : c.crimson}
      />
      <Text style={[s.pillText, isLight ? s.pillTextLight : s.pillTextSurface]}>
        {nextLabel}
      </Text>
    </Pressable>
  );
}

export function LanguagePreferenceSection() {
  const { language, setLanguage, t } = useLanguage();
  const options: { code: AppLanguage; label: string; sub: string; a11y: string }[] = [
    {
      code: 'en',
      label: 'English',
      sub: 'Default',
      a11y: t('lang.selectEnglish'),
    },
    {
      code: 'si',
      label: 'සිංහල',
      sub: 'ශ්‍රී ලංකාව',
      a11y: t('lang.selectSinhala'),
    },
  ];

  return (
    <View style={s.section}>
      <View style={s.headerRow}>
        <View style={s.titleBlock}>
          <Text style={s.sectionTitle}>{t('lang.title')}</Text>
          <Text style={s.subtitle}>{t('lang.subtitle')}</Text>
        </View>
        <Ionicons name="language-outline" size={20} color={c.crimson} />
      </View>

      <View style={s.optionsRow}>
        {options.map((opt) => {
          const selected = language === opt.code;
          return (
            <Pressable
              key={opt.code}
              onPress={() => void setLanguage(opt.code)}
              accessibilityRole="button"
              accessibilityLabel={opt.a11y}
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                s.optionBtn,
                selected && s.optionBtnSelected,
                pressed && { opacity: 0.8 },
              ]}
            >
              <View style={s.optionTextCol}>
                <Text style={[s.optionLabel, selected && s.optionLabelSelected]}>
                  {opt.label}
                </Text>
              </View>
              <Ionicons
                name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                size={19}
                color={selected ? c.crimson : c.textSecondary}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  pillLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderColor: 'rgba(255, 255, 255, 0.30)',
  },
  pillSurface: {
    backgroundColor: c.soft,
    borderColor: '#F2C2CB',
  },
  pillText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
  },
  pillTextLight: {
    color: '#FFFFFF',
  },
  pillTextSurface: {
    color: c.crimson,
  },
  section: {
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: c.divider,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  sectionTitle: {
    ...typography.sectionHeading,
    color: c.text,
  },
  subtitle: {
    ...typography.supporting,
    color: c.textSecondary,
  },
  optionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  optionBtn: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.divider,
    backgroundColor: c.surface,
    gap: 8,
  },
  optionBtnSelected: {
    borderColor: c.crimson,
    backgroundColor: c.soft,
  },
  optionTextCol: {
    flex: 1,
  },
  optionLabel: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: c.text,
  },
  optionLabelSelected: {
    color: c.crimson,
  },
});
