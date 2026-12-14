# BloodLink UI foundations

These are opt-in presentation components. Existing screens, theme exports, navigation,
authentication and validation are unchanged. Do not migrate a screen without its phase approval.
`src/theme/tokens.ts` defines the palette, system typography, spacing, radii, borders,
dimensions, semantic tones and restrained dialog shadow. Existing Header, DonorBottomNav,
StepIndicator, PasswordRecoverySteps and date picker remain the implementations to reuse.

```tsx
import { AppButton, AppTextInput, AppPasswordInput, AppSearchInput,
  AppStatusBadge, AppErrorState, AppConfirmationDialog } from './src/components/ui';

<AppButton label="Save changes" loading={saving} onPress={save}
  icon={color => <Ionicons name="checkmark-outline" size={20} color={color} />} />
<AppTextInput label="Email address" value={email} onChangeText={setEmail}
  keyboardType="email-address" autoCapitalize="none" autoComplete="email"
  error={errors.email} helperText="Use your account email." ref={emailRef} />
<AppPasswordInput label="New password" purpose="new" value={password}
  onChangeText={setPassword} error={errors.password} />
<AppSearchInput label="Search institutions" value={query} onChangeText={setQuery} />
<AppStatusBadge label="Pending review" tone="warning" />
<AppErrorState title="Could not load records" message={error} onRetry={reload} retrying={loading} />
<AppConfirmationDialog visible={confirmOpen} title="Clear this notification?"
  message="Your active request remains available." confirmLabel="Clear notification"
  destructive loading={clearing} error={clearError} onConfirm={clear} onCancel={close} />
```

- Button variants: `primary`, `secondary`, `outlined`, `text`, `destructive`.
  Loading blocks presses, preserves the action label and announces busy state.
- Text input `style` styles the native input; `containerStyle` styles its wrapper.
  Native input props and refs are forwarded. Error messages take precedence over success
  and helper text. Success may be a boolean or caller-supplied message. No validation is performed.
  `multiline` supplies a taller field; keyboard/autofill choices remain native props.
  Icon slots accept React nodes; callers must give interactive adornments accessible labels.
- Password fields default to current-password autofill; `purpose="new"` selects new-password
  autofill. They do not trim, validate, persist or submit passwords.
- Search is controlled. Clearing invokes `onChangeText('')`, optional `onClear`, and restores
  input focus. It does not filter records or fetch data.
- Badge tones: `neutral`, `info`, `success`, `warning`, `error`. Labels convey meaning
  independently of color. Noninteractive badges are not enlarged into buttons.
- `AppLoadingState`, `AppEmptyState` and `AppErrorState` do not fetch or invent data.
- Confirmation requires the app's existing `SafeAreaProvider`. The caller owns async work,
  errors and closing on success. Busy state blocks confirmation/cancellation/backdrop dismissal
  and platform back/Escape. The existing native/web Modal supplies the modal surface and web
  focus containment; transitions deliberately use no animation.

From `mobile-app`:

```sh
npm run type-check
npm run test:ui
npm run preview:ui
```

The standalone `preview/` application uses the existing installed dependencies. It imports no
donor routes, authentication or API services and cannot change application data. No dependency
installation is needed. For automated Chrome checks:

```sh
npm run export:ui
npm run test:ui-browser
```

On PowerShell use `npm.cmd`. Set `CHROMIUM_PATH` if Chrome is installed elsewhere, or
`UI_PREVIEW_PORT` if port 18083 is occupied. Exports, screenshots and browser profiles stay
under ignored `mobile-app/.qa-private/`. Node tests check native prop/event contracts using
host stubs; browser tests exercise actual React Native Web. Neither is native-device testing.
