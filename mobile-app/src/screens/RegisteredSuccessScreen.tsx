import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuthLayout, authStyles as s } from '../components/auth/AuthLayout';
import { AppButton, AppStatusBadge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { isSupportedBloodGroup } from '../utils/authValidation';
import { uiColors as c } from '../theme/tokens';
interface RegisteredSuccessScreenProps { onGoToDashboard: () => void; bloodGroup?: string; isNewAccount?: boolean; }
export function RegisteredSuccessScreen({ onGoToDashboard, bloodGroup, isNewAccount = true }: RegisteredSuccessScreenProps) {
  const { user } = useAuth();
  const group = user?.bloodGroup || bloodGroup;
  const status = user?.verificationStatus;
  return <AuthLayout title={isNewAccount ? 'Your account is ready' : 'Welcome back'} description={user?.fullName ? `Welcome to BloodLink, ${user.fullName}.` : 'Welcome to your BloodLink donor account.'}>
    <Ionicons name="checkmark-circle-outline" size={48} color={c.success} />
    {isSupportedBloodGroup(group) && <View style={s.row}>
      <Text style={s.label}>Blood group</Text>
      <AppStatusBadge label={group} />
    </View>}
    <View style={s.section}>
      <Text style={s.label}>Donor verification</Text>
      <AppStatusBadge label={status === 'approved' ? 'Verified' : status === 'pending' ? 'Review pending' : status === 'rejected' ? 'Needs attention' : 'Not verified'} tone={status === 'approved' ? 'success' : 'neutral'} />
      <Text style={s.text}>You can review your verification status and donor details in Profile.</Text>
    </View>
    <AppButton label="Go to dashboard" onPress={onGoToDashboard} />
  </AuthLayout>;
}
