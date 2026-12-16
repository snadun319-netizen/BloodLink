const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function load(name) {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/utils', name), 'utf8');
  const context = { exports: {} };
  vm.runInNewContext(
    ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    context,
  );
  return context.exports;
}
const { getPasswordError, passwordRequirements } = load('password.ts');
const { BLOOD_GROUPS, isSupportedBloodGroup, isValidEmail, isValidNic } = load('authValidation.ts');

test('password policy accepts exactly the server character classes and length boundaries', () => {
  for (const value of ['Abcdef1!', 'Aa1!' + 'a'.repeat(124), 'Abcdef1/', 'Abcdef1é', ' Abcde1! ']) {
    assert.equal(getPasswordError(value), undefined);
    assert.ok(passwordRequirements(value).every((rule) => rule.met));
  }
});
test('each missing password requirement is rejected, including whitespace-only symbols', () => {
  for (const value of [
    '',
    'Aa1!abc',
    'Aa1!' + 'a'.repeat(125),
    'abcdef1!',
    'ABCDEF1!',
    'Abcdefg!',
    'Abcdef12',
    'Abcdef1 ',
    'Abcdef1\t',
    'Abcdef1\n',
  ]) {
    assert.ok(getPasswordError(value));
  }
});
test('blood groups require an explicit supported value with no fallback', () => {
  assert.equal(BLOOD_GROUPS.length, 8);
  for (const group of BLOOD_GROUPS) assert.equal(isSupportedBloodGroup(group), true);
  for (const value of [undefined, null, '', ' ', 'a+', 'A', 'A +', 'AB', 'unknown'])
    assert.equal(isSupportedBloodGroup(value), false);
});
test('NIC feedback follows both supported Sri Lankan formats', () => {
  for (const value of ['123456789V', '123456789x', ' 123456789012 '])
    assert.equal(isValidNic(value), true);
  for (const value of ['', '123456789', '123456789A', '1234567890123'])
    assert.equal(isValidNic(value), false);
});
test('email validation preserves supported addresses', () => {
  assert.equal(isValidEmail(' Donor+test@example.lk '), true);
  for (const value of ['', 'donor', 'donor@example', 'a b@example.lk'])
    assert.equal(isValidEmail(value), false);
});

// Native property/event contracts complement the real browser journey.
function screenHarness(initialState = [], auth = {}) {
  const React = require('react');
  let cursor = 0;
  const state = [...initialState];
  const react = {
    ...React,
    useRef: (value) => ({ current: value }),
    useState(initial) {
      const slot = cursor++;
      if (!(slot in state)) state[slot] = typeof initial === 'function' ? initial() : initial;
      return [
        state[slot],
        (value) => {
          state[slot] = typeof value === 'function' ? value(state[slot]) : value;
        },
      ];
    },
  };
  function component(file) {
    const exports = {};
    vm.runInNewContext(
      ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../src', file), 'utf8'), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.React,
        },
      }).outputText,
      {
        exports,
        require(name) {
          if (name === 'react') return react;
          if (name === 'react-native')
            return {
              View: 'View',
              Text: 'Text',
              TextInput: 'TextInput',
              StyleSheet: { create: (value) => value },
            };
          if (name === '@expo/vector-icons') return { Ionicons: 'Icon' };
          if (name.includes('AuthContext')) return { useAuth: () => auth };
          if (name.includes('components/ui'))
            return Object.fromEntries(
              ['AppButton', 'AppTextInput', 'AppPasswordInput', 'AppStatusBadge'].map((name) => [
                name,
                name,
              ]),
            );
          if (name.includes('AuthLayout'))
            return {
              AuthLayout: 'AuthLayout',
              AuthError: 'AuthError',
              AuthFooterLink: 'AuthFooterLink',
              authStyles: {},
            };
          if (name.includes('PasswordRequirements'))
            return { PasswordRequirements: 'PasswordRequirements' };
          if (name === '../location/HomeLocationFields') return { default: 'HomeLocationFields' };
          if (name === '../location/homeLocation')
            return { isConfirmedHome: (value) => value.confirmed === true };
          if (name.endsWith('/i18n') || name === 'i18n') {
            const tr = {};
            vm.runInNewContext(
              ts.transpileModule(
                fs.readFileSync(path.resolve(__dirname, '../src/i18n/translations.ts'), 'utf8'),
                { compilerOptions: { module: ts.ModuleKind.CommonJS } },
              ).outputText,
              { exports: tr },
            );
            return {
              useLanguage: () => ({
                language: 'en',
                isSinhala: false,
                setLanguage: () => {},
                toggleLanguage: () => {},
                t: (k, p) => tr.translate('en', k, p),
                td: (v) => tr.translateDynamic('en', v),
                tDistrict: (d) => tr.translateDistrict('en', d),
              }),
            };
          }
          if (name.includes('utils/')) return load(name.split('/').at(-1) + '.ts');
          if (name.includes('theme/tokens')) {
            const output = {};
            vm.runInNewContext(
              ts.transpileModule(
                fs.readFileSync(path.resolve(__dirname, '../src/theme/tokens.ts'), 'utf8'),
                { compilerOptions: { module: ts.ModuleKind.CommonJS } },
              ).outputText,
              { exports: output },
            );
            return output;
          }
          throw new Error('Unexpected import: ' + name);
        },
      },
    );
    return exports;
  }
  function find(node, type, label) {
    if (!React.isValidElement(node)) return undefined;
    if (node.type === type && (!label || node.props.label === label)) return node;
    return React.Children.toArray(node.props.children)
      .map((child) => find(child, type, label))
      .find(Boolean);
  }
  return { component, find, state };
}
test('final registration refuses a missing or invalid blood group even with valid credentials and proof', async () => {
  for (const group of [undefined, '', 'unknown']) {
    let writes = 0;
    const h = screenHarness(['ValidPass1!', 'ValidPass1!', false, false, undefined], {
      register: async () => writes++,
    });
    const { CreateAccountStep4Screen } = h.component('screens/CreateAccountStep4Screen.tsx');
    const node = CreateAccountStep4Screen({
      onSubmit: () => assert.fail('Must not complete'),
      onBack() {},
      onSignIn() {},
      bloodGroup: group,
      registrationData: {
        fullName: 'Preview Donor',
        email: 'preview@example.test',
        phone: '0771234567',
        nic: '123456789V',
        district: 'Colombo',
        registrationToken: 'test-proof',
        bloodGroup: group,
      },
    });
    await h.find(node, 'AppButton', 'Create account').props.onPress();
    assert.equal(writes, 0);
    assert.match(h.state[4], /select your blood group/);
  }
});
test('OTP uses one native input and handles paste, autofill, keyboard submission and disabled state', () => {
  const h = screenHarness(),
    { OtpInput } = h.component('components/auth/OtpInput.tsx');
  const ref = { current: null };
  let code,
    submissions = 0;
  const node = OtpInput.render(
    {
      value: '',
      onChangeText: (value) => {
        code = value;
      },
      disabled: true,
      onSubmit: () => submissions++,
    },
    ref,
  );
  const input = h.find(node, 'TextInput');
  assert.equal(input.props.ref, ref);
  assert.equal(input.props.editable, false);
  assert.equal(input.props.keyboardType, 'number-pad');
  assert.equal(input.props.autoComplete, 'one-time-code');
  assert.equal(input.props.textContentType, 'oneTimeCode');
  assert.ok(input.props.accessibilityLabel);
  input.props.onChangeText('12 34-567');
  assert.equal(code, '123456');
  input.props.onSubmitEditing();
  assert.equal(submissions, 1);
});
