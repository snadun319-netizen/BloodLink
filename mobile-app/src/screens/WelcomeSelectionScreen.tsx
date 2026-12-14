import React from 'react';
import {
  Image,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppButton, AppStatusBadge } from '../components/ui';
import { borders, dimensions, radii, spacing, typography, uiColors as c } from '../theme/tokens';

interface WelcomeSelectionScreenProps {
  onGetStarted: () => void;
  onLogIn: () => void;
}

export const WelcomeSelectionScreen: React.FC<WelcomeSelectionScreenProps> = ({
  onGetStarted,
  onLogIn,
}) => {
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
            <AppStatusBadge label="Sri Lanka" tone="neutral" />
          </View>

          <View style={s.hero}>
            <View style={s.logoPanel}>
              <View style={s.logoCard}>
                <Image
                  source={require('../../assets/images/logo.png')}
                  style={s.logoImage}
                  resizeMode="contain"
                  accessible={false}
                />
              </View>
              <Text style={s.panelLabel}>Smart blood donation</Text>
            </View>

            <View style={s.heading}>
              <Text accessibilityRole="header" style={s.title}>
                Connect with verified blood requests near you
              </Text>
              <Text style={s.description}>
                Your smart assistant for life-saving connections with verified hospitals and blood banks.
              </Text>
            </View>
          </View>

          <View style={s.actions}>
            <AppButton
              label="Get Started"
              variant="primary"
              onPress={onGetStarted}
            />
            <AppButton
              label="Log In"
              variant="outlined"
              onPress={onLogIn}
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
    gap: spacing.xxl,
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
  hero: {
    gap: spacing.xxl,
  },
  logoPanel: {
    backgroundColor: c.background,
    borderWidth: borders.regular,
    borderColor: c.divider,
    borderRadius: radii.panel,
    paddingVertical: spacing.section,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  logoCard: {
    width: 80,
    height: 80,
    borderRadius: radii.panel,
    backgroundColor: c.surface,
    borderWidth: borders.regular,
    borderColor: c.divider,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoImage: {
    width: 48,
    height: 48,
  },
  panelLabel: {
    ...typography.label,
    color: c.burgundy,
  },
  heading: {
    gap: spacing.sm,
  },
  title: {
    ...typography.title,
    color: c.text,
  },
  description: {
    ...typography.body,
    color: c.textSecondary,
  },
  actions: {
    gap: spacing.md,
    paddingTop: spacing.md,
  },
});
