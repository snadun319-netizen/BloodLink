# Phase 3 authentication and registration

Implemented on 14 December 2026. Work is limited to the mobile authentication
experience. Phase 2 components and existing feature screens remain in place.
No dependencies were added. Nothing was committed, pushed or deployed.

## Screens and behavior

All nine approved screens now use consistent burgundy actions, restrained
crimson progress, platform typography, labelled inputs, inline feedback and
scrolling forms. Login supports the existing phone/email methods; its misleading
biometric action was removed.

Registration preserves phone normalization, optional DOB and the existing
minimum account age. NIC feedback accepts nine digits followed by V/X or twelve
digits. District selection uses the existing 25 districts. Blood group must be
explicitly selected from the existing eight groups; the final submission also
rejects missing/invalid groups and has no A+ fallback.

Registration and recovery share one exact password validator: 8–128 characters,
ASCII uppercase, lowercase and number, and a non-alphanumeric, non-whitespace
special character. Neither passwords nor confirmation values are trimmed. Both
forms require confirmation and show live requirements rather than a strength
score. Success appears only after the existing service confirms completion.

The shared OTP presentation has one actual input and six visual cells. It
supports multi-digit paste, focus forwarding and native one-time-code autofill
properties. Registration's send/verify timestamps, proof and expiry helpers are
unchanged. Recovery retains the existing resend cooldown but no longer displays
an invented expiry countdown. Readable service errors cover invalid/expired
codes. Back-navigation preserves registration state and existing valid proof.

Ref guards and disabled/loading controls prevent repeated pending writes.
Registration and password-reset failures are not automatically replayed.
`App.tsx` waits for splash completion and existing AuthContext restoration before
choosing Home or Welcome. Other routes and authentication infrastructure retain
their existing implementation.

## Modified files

- `mobile-app/App.tsx`
- `mobile-app/package.json` — authentication test scripts only in this phase
- `mobile-app/src/screens/LoginScreen.tsx`
- `mobile-app/src/screens/CreateAccountStep1Screen.tsx`
- `mobile-app/src/screens/CreateAccountStep2Screen.tsx`
- `mobile-app/src/screens/CreateAccountStep3Screen.tsx`
- `mobile-app/src/screens/CreateAccountStep4Screen.tsx`
- `mobile-app/src/screens/RegisteredSuccessScreen.tsx`
- `mobile-app/src/screens/ResetPasswordStep1Screen.tsx`
- `mobile-app/src/screens/ResetPasswordStep2Screen.tsx`
- `mobile-app/src/screens/ResetPasswordStep3Screen.tsx`

## Created files

- `mobile-app/src/components/auth/AuthLayout.tsx`
- `mobile-app/src/components/auth/OtpInput.tsx`
- `mobile-app/src/components/auth/PasswordRequirements.tsx`
- `mobile-app/src/components/auth/README.md`
- `mobile-app/src/utils/authValidation.ts`
- `mobile-app/src/utils/password.ts`
- `mobile-app/tests/auth.test.cjs`
- `mobile-app/tests/auth-browser.mjs`
- `mobile-app/PHASE_3_REPORT.md`

Existing Phase 2 uncommitted files were retained. Generated exports and browser
artifacts are in ignored `mobile-app/.qa-private/`.

## Components integrated

Reused `AppButton`, `AppTextInput`, `AppPasswordInput`, `AppStatusBadge`,
`AppLoadingState`, `StepIndicator` and `BirthDatePicker`. Authentication-specific
composition and examples are documented in `src/components/auth/README.md`.
The old `PasswordRecoverySteps` remains unchanged; it was not reused because
its copy asserts a fixed reset-code lifetime not supplied by the API.

## Validation

- `npm.cmd run type-check` — passed.
- Node tests for auth, phone, birth date, registration, shared UI, profile,
  activity, feature utilities, maps, banks, directions and PDF templates —
  **93 passed, 0 failed**. Seven auth tests cover password-policy boundaries and
  character classes, explicit blood groups, NIC/email validation, final-screen
  rejection of absent groups, and OTP input/event contracts.
- `npx.cmd expo export --platform web --output-dir .qa-private/auth-export` —
  passed. Metro recovered from a cache-read warning by performing a full crawl.
- `npm.cmd run test:auth-browser` — passed against the actual exported app with
  intercepted synthetic API responses. Checks include all nine screens at
  **320, 390 and 430px**, phone/email login, invalid credentials, network failure,
  password visibility/policy/confirmation, OTP multi-digit entry, resend and
  errors, registration navigation, pending-write guards, failure/retry, request
  payloads, success states and restored/expired sessions.
- `git diff --check` — passed.

The legacy `requests.test.cjs` suite was not included; AGENTS.md documents its
unrelated mock-service test debt. No final executed check failed.

## Limits and remaining work

Document upload remains explicitly unavailable; registration submits no document
and makes no upload/verification approval claim. Connecting that feature needs
a separate approved integration task.

Browser verification used synthetic data and did not send real OTPs, register
real donors or reset real passwords. Real email delivery and Android/iOS device
keyboard/autofill behavior were not tested. Native OTP properties and event
contracts were checked without a device renderer. No backend, database,
dashboard, shared theme migration, JWT/SecureStore/refresh change or Phase 4
screen work was performed.

Screenshots are under `.qa-private/auth-review/`, including `login-390.png`,
`registration-details-320.png`, `registration-blood-group-390.png`,
`registration-password-390.png`, `registration-success-390.png` and
`recovery-password-430.png`.
