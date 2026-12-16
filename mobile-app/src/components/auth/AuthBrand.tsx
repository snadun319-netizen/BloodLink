import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useLanguage } from '../../i18n';
import { dimensions, shadows, spacing, typography, uiColors as c } from '../../theme/tokens';

export const brandLogo = require('../../../assets/images/logo.png');

export function AuthBrand() {
  const { t } = useLanguage();
  return (
    <View style={s.brand}>
      <View style={s.halo}>
        {[280, 420, 560].map((size) => (
          <View
            key={size}
            pointerEvents="none"
            style={[
              s.ripple,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
              },
            ]}
          />
        ))}
        <View style={s.tile}>
          <Image source={brandLogo} style={s.logo} resizeMode="contain" accessible={false} />
        </View>
      </View>
      <Text accessibilityRole="header" style={s.name}>
        BloodLink
      </Text>
      <Text style={s.tagline}>{t('app.tagline')}</Text>
    </View>
  );
}

export const entry = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.crimson },
  scroll: { flexGrow: 1 },
  sheet: { backgroundColor: c.surface, borderTopLeftRadius: 32, borderTopRightRadius: 32 },
  content: {
    width: '100%',
    maxWidth: dimensions.dialog,
    alignSelf: 'center',
    paddingHorizontal: spacing.xxl,
  },
  action: { minHeight: 54 },
});

const s = StyleSheet.create({
  brand: { alignItems: 'center', paddingHorizontal: spacing.lg },
  halo: {
    padding: 7,
    backgroundColor: '#ffffff26',
    borderRadius: 35,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ripple: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: '#ffffff12',
    backgroundColor: '#ffffff06',
  },
  tile: {
    ...shadows.dialog,
    width: 104,
    height: 104,
    borderRadius: 28,
    backgroundColor: c.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logo: { width: 68, height: 68 },
  name: {
    ...typography.display,
    fontSize: 44,
    lineHeight: 54,
    letterSpacing: -1.5,
    color: c.surface,
    marginTop: spacing.xl,
    textAlign: 'center',
  },
  tagline: {
    ...typography.body,
    color: c.soft,
    letterSpacing: 0.6,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
