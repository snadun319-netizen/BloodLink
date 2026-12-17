// Standalone entry point. Never imported by the donor application's routing.
import { registerRootComponent } from 'expo';
import React, { useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AppButton, AppConfirmationDialog, AppEmptyState, AppErrorState, AppLoadingState,
  AppPasswordInput, AppSearchInput, AppStatusBadge, AppTextInput } from '../src/components/ui';
import { spacing, statusColors, typography, uiColors as c } from '../src/theme/tokens';

function Gallery() {
  const [name, setName] = useState('');
  const [search, setSearch] = useState('');
  const [password, setPassword] = useState('');
  const [dialog, setDialog] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [result, setResult] = useState('No action taken.');
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  return <SafeAreaView style={s.page}>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>BloodLink UI foundations</Text>
      <Text style={s.body}>Component preview only. No donor data or backend requests.</Text>
      <Text style={s.heading}>Actions</Text>
      <View style={s.actions}>{(['primary', 'secondary', 'outlined', 'text', 'destructive'] as const).map(variant =>
        <AppButton key={variant} label={`${variant[0].toUpperCase()}${variant.slice(1)} action`} variant={variant} onPress={() => setResult(`${variant} pressed`)} />)}</View>
      <AppButton label="Disabled action" disabled onPress={() => setResult('Unexpected disabled press')} />
      <AppButton label="Saving changes" loading onPress={() => setResult('Unexpected loading press')} />
      <AppButton label="View donation record" variant="outlined" icon={color => <Ionicons name="document-text-outline" size={20} color={color} />} />
      <Text accessibilityLiveRegion="polite" style={s.body}>{result}</Text>

      <Text style={s.heading}>Fields</Text>
      <AppTextInput ref={input} label="Donor name" value={name} onChangeText={setName} placeholder="Enter your name" helperText="Use the name on your account." />
      <AppButton label="Focus donor name" variant="text" onPress={() => input.current?.focus()} />
      <AppTextInput label="Email with error" defaultValue="incomplete" keyboardType="email-address" autoCapitalize="none" error="Enter a valid email address." />
      <AppTextInput label="Confirmed field" defaultValue="Confirmed entry" success="Entry confirmed." />
      <AppTextInput label="Read-only field" value="Editing unavailable" editable={false} />
      <AppTextInput label="Loading field" loading value="" placeholder="Loading..." />
      <AppTextInput label="Notes" multiline placeholder="Optional notes" helperText="The caller owns validation and submission." />
      <AppPasswordInput label="Account password" value={password} onChangeText={setPassword} purpose="new" placeholder="Enter a password" />
      <AppSearchInput label="Search institutions" value={search} onChangeText={setSearch} placeholder="Search by name" />
      <Text testID="search-result" style={s.body}>{search ? `Search: ${search}` : 'Search is empty'}</Text>

      <Text style={s.heading}>Status</Text>
      <View style={s.actions}>{(Object.keys(statusColors) as Array<keyof typeof statusColors>).map(tone =>
        <AppStatusBadge key={tone} tone={tone} label={`${tone[0].toUpperCase()}${tone.slice(1)}`} />)}</View>
      <Text style={s.heading}>Feedback</Text>
      <AppLoadingState label="Loading records..." />
      <AppEmptyState title="No records yet" message="Recorded activities will appear here." />
      <AppErrorState title="Could not load records" message="Check your connection and try again." onRetry={() => setResult('Retry requested')} />
      <Text style={s.heading}>Confirmation</Text>
      <AppButton label="Open confirmation" onPress={() => { setFailure(''); setDialog(true); }} />
      <AppConfirmationDialog testID="preview-confirmation" visible={dialog} title="Clear this preview?" message="This demonstrates confirmation, cancellation and a failed submission. No records are changed."
        confirmLabel="Confirm preview" destructive loading={busy} error={failure} onCancel={() => { setDialog(false); setResult('Cancelled'); }}
        onConfirm={() => { setBusy(true); setTimeout(() => { setBusy(false); setFailure('Preview failure. Please try again.'); }, 700); }} />
    </ScrollView>
  </SafeAreaView>;
}
function Preview() { return <SafeAreaProvider><Gallery /></SafeAreaProvider>; }
registerRootComponent(Preview);
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: spacing.xl, paddingBottom: spacing.section, gap: spacing.lg },
  title: { ...typography.title, color: c.burgundy }, heading: { ...typography.section, color: c.text, marginTop: spacing.xl },
  body: { ...typography.body, color: c.textSecondary }, actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
