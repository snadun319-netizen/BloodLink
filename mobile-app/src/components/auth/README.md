# Authentication presentation

`AuthLayout` composes the existing `StepIndicator` with Phase 2 tokens and
buttons. It provides a bounded, scrolling form with keyboard avoidance.
`AuthError` announces service failures inline. Recovery uses `StepIndicator`
because the older `PasswordRecoverySteps` contains a fixed validity claim that
the reset API does not return. The older component remains unchanged.

`OtpInput` extracts registration's single-input pattern for both email OTP
flows. The six visual cells are hidden from assistive technology; the real
input supports multi-digit entry, paste, one-time-code autofill properties and
forwarded focus. It owns no requests, expiry periods or verification proof.

`PasswordRequirements` displays the results of `utils/password.ts`; both
registration and recovery use that same validator. It reports requirements,
not a password strength score. Passwords are never trimmed.

```tsx
<AuthLayout title="Verify your email" description="Enter the code from your email.">
  <OtpInput value={code} onChangeText={setCode} disabled={busy} />
  <AuthError message={error} />
  <AppButton label="Verify email" loading={busy} onPress={verify} />
</AuthLayout>
```

From `mobile-app`, run `npm run type-check` and `npm run test:auth`.
To exercise the actual application with synthetic intercepted API responses:

```powershell
npx.cmd expo export --platform web --output-dir .qa-private/auth-export
npm.cmd run test:auth-browser
```

The browser script uses installed Chrome (`CHROMIUM_PATH` overrides its path).
It tests 320, 390 and 430px widths. Screenshots and temporary browser profiles
stay in ignored `.qa-private/auth-review/`; do not publish exported bundles or
artifacts containing local configuration. No real accounts, emails or OTPs are
used. Native OTP autofill and on-device keyboard behavior need Android/iOS
device verification.
