const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

// Native prop/event contracts without installing a renderer. Real React Native Web
// interactions, refs and modal focus are tested separately by ui-browser.mjs.
function harness(os = 'ios') {
  let values = [], cursor = 0;
  const react = { ...React,
    useState(initial) { const slot = cursor++; if (!(slot in values)) values[slot] = typeof initial === 'function' ? initial() : initial;
      return [values[slot], value => { values[slot] = typeof value === 'function' ? value(values[slot]) : value; }]; },
    useId: () => 'contract-field', useRef: value => ({ current: value }), useEffect() {}, useImperativeHandle() {},
  };
  const cache = new Map();
  function load(name) {
    const file = path.resolve(__dirname, '../src', name);
    if (cache.has(file)) return cache.get(file);
    const exports = {}; cache.set(file, exports);
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React }
    }).outputText, { exports, require: name => {
      if (name === 'react') return react;
      if (name === 'react-native') return {
        Platform: { OS: os },
        StyleSheet: { create: value => value, absoluteFill: {}, absoluteFillObject: {} },
        Dimensions: { get: () => ({ width: 390, height: 844 }) },
        AccessibilityInfo: { isReduceMotionEnabled: async () => false, addEventListener: () => ({ remove() {} }) },
        ...Object.fromEntries(['Pressable','View','Text','TextInput','Modal','ScrollView','ActivityIndicator','KeyboardAvoidingView'].map(key => [key, key])),
      };
      if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
      if (name === '@expo/vector-icons') return { Ionicons: 'Icon' };
      if (name === '../../i18n' || name.endsWith('/i18n')) {
        const tr = load('i18n/translations.ts');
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
      const relative = path.resolve(path.dirname(file), name);
      const resolved = ['.ts','.tsx'].map(ext => relative + ext).find(fs.existsSync);
      assert.ok(resolved, `Unexpected import: ${name}`);
      return load(path.relative(path.resolve(__dirname, '../src'), resolved));
    } });
    return exports;
  }
  return { load, render(component, props, ref = null) { cursor = 0; return typeof component === 'function' ? component(props) : component.render(props, ref); } };
}
const children = node => React.Children.toArray(node.props.children);
const flatten = styles => Object.assign({}, ...[styles].flat(Infinity).filter(Boolean));
function find(node, type) {
  if (!React.isValidElement(node)) return undefined;
  if (node.type === type) return node;
  return children(node).map(child => find(child, type)).find(Boolean);
}

test('all button variants have usable labels and touch targets', () => {
  for (const variant of ['primary','secondary','outlined','text','destructive']) {
    const h=harness(), { AppButton }=h.load('components/ui/AppButton.tsx');
    const node=h.render(AppButton,{label:'Save changes',variant});
    assert.equal(node.props.accessibilityRole,'button');assert.equal(node.props.accessibilityLabel,'Save changes');
    assert.ok(flatten(node.props.style({pressed:false})).minHeight>=44);
  }
});
test('disabled and loading buttons cannot submit and expose their state', () => {
  for(const props of [{disabled:true},{loading:true},{accessibilityState:{busy:true}}]) {
    const h=harness(), {AppButton}=h.load('components/ui/AppButton.tsx');
    const node=h.render(AppButton,{label:'Save',onPress:()=>assert.fail('Must not submit'),...props});
    assert.equal(node.props.disabled,true);assert.equal(node.props.onPress,undefined);assert.equal(node.props.accessibilityState.disabled,true);
    if(props.loading) {assert.equal(node.props.accessibilityState.busy,true);assert.ok(find(node,'ActivityIndicator'));}
  }
});
test('input focus is visible, events are forwarded, and native properties/ref survive', () => {
  const h=harness(), {AppTextInput}=h.load('components/ui/AppTextInput.tsx');let focus=0,blur=0;
  const ref={current:null},props={label:'Phone',keyboardType:'phone-pad',maxLength:20,onFocus:()=>focus++,onBlur:()=>blur++};
  let node=h.render(AppTextInput,props,ref), input=find(node,'TextInput');
  assert.equal(input.props.ref,ref);assert.equal(input.props.keyboardType,'phone-pad');assert.equal(input.props.maxLength,20);
  input.props.onFocus({});node=h.render(AppTextInput,props,ref);
  assert.equal(flatten(children(node)[1].props.style).outlineWidth,2);assert.equal(focus,1);
  find(node,'TextInput').props.onBlur({});node=h.render(AppTextInput,props,ref);
  assert.equal(flatten(children(node)[1].props.style).outlineWidth,undefined);assert.equal(blur,1);
});
test('error takes precedence over success and is announced near its input', () => {
  const h=harness('web'), {AppTextInput}=h.load('components/ui/AppTextInput.tsx');
  const node=h.render(AppTextInput,{label:'Email',error:'Enter a valid email.',success:'Saved',helperText:'Helper'});
  const input=find(node,'TextInput'),message=children(node).at(-1);
  assert.equal(message.props.children,'Enter a valid email.');assert.equal(message.props.accessibilityRole,'alert');
  assert.equal(input.props['aria-invalid'],true);assert.equal(input.props['aria-describedby'],message.props.nativeID);
});
test('caller-provided success and icon slots render without inventing validation', () => {
  const h=harness(), {AppTextInput}=h.load('components/ui/AppTextInput.tsx');
  const {uiColors}=h.load('theme/tokens.ts');const icon=React.createElement('Icon',{name:'checkmark'});
  const node=h.render(AppTextInput,{label:'Phone',success:'Saved by caller',leadingIcon:icon,trailingIcon:icon});
  assert.equal(flatten(children(node)[1].props.style).borderColor,uiColors.success);
  assert.equal(children(node).at(-1).props.children,'Saved by caller');
  assert.equal(children(children(node)[1]).length,3);
});
test('badge labels remain accessible independently of their semantic color', () => {
  const h=harness(), {AppStatusBadge}=h.load('components/ui/AppStatusBadge.tsx');
  for(const tone of ['neutral','info','success','warning','error']) {
    const node=h.render(AppStatusBadge,{label:'Pending review',tone});
    assert.equal(node.props.accessibilityLabel,'Pending review');assert.equal(node.props.accessible,true);
  }
});
test('input disabled, read-only and loading state works across platform contracts', () => {
  for(const os of ['android','ios','web']) for(const props of [{disabled:true},{editable:false},{loading:true},{readOnly:true}]) {
    const h=harness(os), {AppTextInput}=h.load('components/ui/AppTextInput.tsx');
    const input=find(h.render(AppTextInput,{label:'Name',...props}),'TextInput');
    assert.equal(input.props.editable,false);assert.equal(input.props.accessibilityState.disabled,true);
    assert.equal(input.props.accessibilityState.busy,!!props.loading);
  }
});
test('password toggles securely and defaults to correct autofill/keyboard properties', () => {
  const h=harness(), {AppPasswordInput}=h.load('components/ui/AppPasswordInput.tsx');
  let node=h.render(AppPasswordInput,{label:'New password',purpose:'new'});
  assert.equal(node.props.secureTextEntry,true);assert.equal(node.props.autoComplete,'new-password');assert.equal(node.props.autoCapitalize,'none');
  node.props.trailingIcon.props.onPress();node=h.render(AppPasswordInput,{label:'New password',purpose:'new'});
  assert.equal(node.props.secureTextEntry,false);assert.equal(node.props.trailingIcon.props.accessibilityLabel,'Hide new password');
});
test('search clearing uses the supplied handler without owning business data', () => {
  const h=harness(), {AppSearchInput}=h.load('components/ui/AppSearchInput.tsx');let value='Kandy',clears=0;
  let node=h.render(AppSearchInput,{label:'Search banks',value,onChangeText:next=>value=next,onClear:()=>clears++});
  assert.equal(node.props.returnKeyType,'search');node.props.trailingIcon.props.onPress();assert.equal(value,'');assert.equal(clears,1);
  node=h.render(AppSearchInput,{label:'Search banks',value,onChangeText:()=>{}});assert.equal(node.props.trailingIcon,undefined);
});
test('read-only search and password fields disable their interactive adornments', () => {
  const h=harness(),{AppSearchInput}=h.load('components/ui/AppSearchInput.tsx'),{AppPasswordInput}=h.load('components/ui/AppPasswordInput.tsx');
  assert.equal(h.render(AppSearchInput,{label:'Search',value:'Saved query',readOnly:true,onChangeText:()=>{}}).props.trailingIcon.props.disabled,true);
  assert.equal(h.render(AppPasswordInput,{label:'Password',readOnly:true}).props.trailingIcon.props.disabled,true);
});
test('confirmation remains caller-controlled and blocks dismissal while busy', () => {
  const h=harness(), {AppConfirmationDialog}=h.load('components/ui/AppConfirmationDialog.tsx');let cancelled=0;
  const props={visible:true,title:'Clear notice?',message:'A preview.',confirmLabel:'Clear',onConfirm:()=>{},onCancel:()=>cancelled++};
  let node=h.render(AppConfirmationDialog,{...props,loading:true});assert.equal(node.props.visible,true);node.props.onRequestClose();assert.equal(cancelled,0);
  node=h.render(AppConfirmationDialog,props);node.props.onRequestClose();assert.equal(cancelled,1);
});
test('error feedback exposes a real retry callback and busy state', () => {
  const h=harness(), {AppErrorState}=h.load('components/ui/AppFeedback.tsx');let retries=0;
  const node=h.render(AppErrorState,{title:'Could not load',onRetry:()=>retries++,retrying:true});
  assert.equal(children(node)[1].props.accessibilityRole,'alert');const retry=children(node).at(-1);
  assert.equal(retry.props.loading,true);retry.props.onPress();assert.equal(retries,1);
});
test('semantic badge contrast and field boundaries remain readable', () => {
  const {statusColors,uiColors}=harness().load('theme/tokens.ts');
  const luminance=hex=>hex.match(/\w\w/g).map(part=>parseInt(part,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
  const contrast=(a,b)=>{const x=luminance(a.slice(1)),y=luminance(b.slice(1));return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
  for(const [tone,colors] of Object.entries(statusColors))assert.ok(contrast(colors.foreground,colors.background)>=4.5,tone);
  assert.ok(contrast(uiColors.border,uiColors.surface)>=3);assert.ok(contrast(uiColors.surface,uiColors.burgundy)>=4.5);
});
