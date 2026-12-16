// Export the actual app to .qa-private/auth-export first. All remote requests are intercepted; no real accounts or messages are used.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';

const root = path.resolve('.qa-private/auth-export');
const output = path.resolve('.qa-private/auth-review');
const profile = path.join(output, 'chrome-' + crypto.randomUUID());
const port = Number(process.env.AUTH_PREVIEW_PORT || 18084);
const chromium = process.env.CHROMIUM_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
await fs.mkdir(profile, { recursive: true });
const server = http.createServer(async (req, res) => {
  const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname.replace(/\/$/, '/index.html'));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  try { const content = await fs.readFile(file);
    res.setHeader('Content-Type', ({'.html':'text/html','.js':'text/javascript','.ttf':'font/ttf','.png':'image/png'})[path.extname(file)] || 'application/octet-stream');res.end(content);
  } catch { res.writeHead(404).end(); }
});
await new Promise((resolve,reject) => { server.once('error',reject);server.listen(port,'127.0.0.1',resolve); });
const browser = spawn(chromium,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--remote-allow-origins=*',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));
let socket;
try {
  let debugPort;
  for(let i=0;i<100;i++){const text=await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8').catch(()=> '');if(text){debugPort=Number(text.split('\n')[0]);break;}await delay(100);}
  assert.ok(debugPort,'Chrome started');
  const targets=await(await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl.replace('localhost','127.0.0.1'));
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let id=0;const pending=new Map(),errors=[];
  function send(method,params={}){return new Promise((resolve,reject)=>{const current=++id;const timer=setTimeout(()=>reject(new Error('Timed out: '+method)),15000);pending.set(current,{resolve,reject,timer});socket.send(JSON.stringify({id:current,method,params}));});}
  const calls = [], unexpected = [];
  let loginFailures = 1, loginNetworkFailures = 1, registerFailures = 1, resetFailures = 1, otpFailures = 1, resetOtpFailures = 1, meDelay = 0, invalidSession = false;
  const user = { id: 991, fullName: 'Preview Donor', email: 'preview@example.test', role: 'donor', status: 'active', bloodGroup: 'O-', verificationStatus: 'not_submitted' };
  socket.onmessage=({data})=>{const message=JSON.parse(data);
    if (message.method === 'Fetch.requestPaused') {
      const { requestId, request } = message.params;
      const url = new URL(request.url), route = url.pathname.replace(/^\/api/, '');
      if (url.hostname === '127.0.0.1' && url.port === String(port)) { void send('Fetch.continueRequest', {requestId}); return; }
      const entry = { route, method: request.method, body: request.postData ? JSON.parse(request.postData) : {} };
      if (request.method !== 'OPTIONS') calls.push(entry);
      let response = {}, status = 200, pause = request.method === 'POST' ? 550 : 0;
      if (request.method === 'OPTIONS') {}
      else if (route === '/auth/login') {
        if (loginFailures-- > 0) { status = 401; response = { error: 'Email or password is incorrect.' }; }
        else if (loginNetworkFailures-- > 0) { void send('Fetch.failRequest', {requestId, errorReason:'InternetDisconnected'}); return; }
        else response = { accessToken: 'qa-access', refreshToken: 'qa-refresh', user };
      } else if (route === '/auth/register') {
        if (registerFailures-- > 0) { status = 503; response = { error: 'Registration could not be completed. Please try again.' }; }
        else response = { accessToken: 'qa-access', refreshToken: 'qa-refresh', user };
      } else if (route === '/auth/send-otp' || route === '/auth/forgot-password') response = { message: 'Code requested.' };
      else if (route === '/auth/verify-otp') {
        if (otpFailures-- > 0) { status = 400; response = { error: 'This code is invalid or expired. Request a new code.' }; }
        else response = { verified: true, registrationToken: 'qa-registration-proof' };
      } else if (route === '/auth/verify-reset-otp') {
        if (resetOtpFailures-- > 0) { status = 400; response = { error: 'This code is invalid or expired. Request a new code.' }; }
        else response = { resetToken: 'qa-reset-proof' };
      } else if (route === '/auth/reset-password') {
        if (resetFailures-- > 0) { status = 503; response = { error: 'Password could not be reset. Please try again.' }; }
        else response = { message: 'Password reset.' };
      } else if (route === '/auth/me') { pause = meDelay; response = { user }; if (invalidSession) {status = 403; response = { error: 'Session expired. Please sign in again.' };} }
      else if (route === '/auth/refresh') {status = 403; response = {error: 'Session expired.'};}
      else if (route === '/auth/logout') response = { message: 'Signed out.' };
      else if (route === '/donors/me/current-location' && request.method === 'GET') response = { consented: false };
      else if (route === '/requests/me') response = { donorInitials: 'PD', donorName: 'Preview Donor', unreadAlertsCount: 0, unreadNotificationsCount: 0, activeCount: 0, alerts: [], activeMission: null, emptyState: {title:'No matching requests',message:'Check again later.'} };
      else if (route === '/donors/home') response = { donor: { name: 'Preview Donor', initials: 'PD', isVerified: false, bloodGroup: 'O-', rhGroup: '-', authorityVerified: false, lastDonationDate: '', nextEligibleStatus: 'Not recorded', qualificationInterval: '90 days', totalDonations: 0, monthlyGain: 0, urgentRequestsCount: 0, matchedRequestsCount: 0, unreadNotificationsCount: 0 }, emergencyMatch: null, requests: [] };
      else { unexpected.push(route); status = 404; response = { error: 'Unavailable in this test.' }; }
      void delay(pause).then(() => send('Fetch.fulfillRequest', { requestId, responseCode: status,
        responseHeaders: [{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'*'},{name:'Access-Control-Allow-Headers',value:'Content-Type, Authorization'},{name:'Access-Control-Allow-Methods',value:'GET, POST, PATCH, OPTIONS'}], body: Buffer.from(JSON.stringify(response)).toString('base64') })).catch(error => errors.push(error.message));
    }
    if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.text);
    if(message.method==='Runtime.consoleAPICalled' && message.params.args.some(arg=>typeof arg.value==='string' && arg.value.includes('Unexpected text node')))errors.push('Unexpected text node in React Native View');
    if(message.id && pending.has(message.id)){const work=pending.get(message.id);pending.delete(message.id);clearTimeout(work.timer);message.error?work.reject(new Error(message.error.message)):work.resolve(message.result);}
  };
  async function evaluate(expression){const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);return result.result.value;}
  async function wait(expression){for(let i=0;i<600;i++){if(await evaluate(`Boolean(${expression})`))return;await delay(100);}throw new Error('Timed out: '+expression+' '+await evaluate('document.body.innerText'));}
  async function click(label){await evaluate(`(()=>{const n=[...document.querySelectorAll('[role="button"],[role="radio"],button,[tabindex="0"]')].find(n=>n.getAttribute('aria-label')===${JSON.stringify(label)} || n.textContent.trim()===${JSON.stringify(label)});if(!n)throw Error('Missing button: '+${JSON.stringify(label)});n.click();})()`);await delay(100);}
  async function fill(label,value){await evaluate(`(()=>{const n=document.querySelector('[aria-label="${label}"]');const proto=n.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(n,${JSON.stringify(value)});n.dispatchEvent(new Event('input',{bubbles:true}));})()`);}
  async function shot(name){await delay(150);const result=await send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(output,name+'.png'),Buffer.from(result.data,'base64'));}
  await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
  await send('Page.bringToFront');await send('Emulation.setFocusEmulationEnabled',{enabled:true});

  await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.google = { maps: {
    Map: class { addListener(name, fn) { if (name === 'click') window.tapHomeMap = fn; return { remove() {} }; } panTo() {} setZoom() {} },
    marker: { AdvancedMarkerElement: class { addListener() { return { remove() {} }; } } }
  } };` });
  await send('Fetch.enable', { patterns: [{urlPattern:'http://*',requestStage:'Request'},{urlPattern:'https://*',requestStage:'Request'}] });

  const count = route => calls.filter(call => call.route === route).length;
  async function layouts(name) {
    for (const width of [320,390,430]) {
      await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
      await delay(100);
      assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'), name+' fits '+width);
      assert.ok(await evaluate(`[...document.querySelectorAll('input')].every(n=>{const r=n.getBoundingClientRect();return r.width>30 && r.left>=0 && r.right<=innerWidth;})`), name+' inputs fit '+width);
      await shot(name+'-'+width);
    }
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:false});
  }
  async function doubleClick(label) { await click(label); await click(label); }
  async function fresh() {
    await evaluate('localStorage.clear()'); await send('Page.reload');
    await wait('document.body?.innerText.includes("Log In")');
  }
  async function home() { await wait('document.body.innerText.includes("Preview Donor")'); }
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:`http://127.0.0.1:${port}`});
  await wait('document.body?.innerText.includes("Smart blood donation")');
  await shot('splash');
  await wait('document.body.innerText.includes("Log In")');
  await shot('welcome');
  await send('Emulation.setDeviceMetricsOverride',{width:320,height:568,deviceScaleFactor:1,mobile:false});
  await delay(200);
  await shot('welcome-small');
  assert.ok(await evaluate(`document.querySelector('[aria-label="Log In"]').getBoundingClientRect().bottom <= innerHeight`));
  await click('Log In');
  await shot('login-small');
  assert.ok(await evaluate(`document.querySelector('[aria-label="Sign In"]').getBoundingClientRect().bottom <= innerHeight`));
  await click('Back');
  await click('Log In'); await wait('document.body.innerText.includes("Welcome back")');
  await layouts('login');
  assert.equal(await evaluate('/Face ID|Fingerprint/.test(document.body.innerText)'),false);
  await click('Phone'); await fill('Mobile number','123'); await click('Sign In'); await wait('document.body.innerText.includes("valid Sri Lankan")');
  assert.equal(count('/auth/login'),0);
  await click('Email'); await fill('Email address','preview@example.test'); await fill('Password','Preview1!');
  await click('Show password'); assert.equal(await evaluate(`document.querySelector('[aria-label="Password"]').type`),'text');
  await click('Hide password');
  await doubleClick('Sign In');
  await wait('document.body.innerText.includes("Email or password is incorrect.")'); assert.equal(count('/auth/login'),1);
  await shot('login-error');
  await click('Sign In'); await wait('document.body.innerText.includes("Network error")'); assert.equal(count('/auth/login'),2);
  await doubleClick('Sign In'); await home(); assert.equal(count('/auth/login'),3);
  // Restored sessions choose Home, including when restoration finishes after the splash.
  meDelay = 3500; await send('Page.reload');
  await wait('document.body?.innerText.includes("Restoring your session")');
  assert.equal(await evaluate('document.body.innerText.includes("Log In")'),false);
  await home(); meDelay = 0;
  invalidSession = true; await send('Page.reload'); await wait('document.body?.innerText.includes("Log In")');
  assert.equal(await evaluate('localStorage.getItem("bloodlink_access_token")'),null);
  invalidSession = false;
  await click('Get Started'); await click('Next'); await click('Next'); await click('Continue');
  await wait('document.body.innerText.includes("Become a donor")'); await layouts('registration-details');
  await click('Continue'); await wait('document.body.innerText.includes("Select your district.")');
  await fill('Full name','Preview Donor'); await fill('Email address','preview@example.test'); await fill('Mobile number','0771234567');
  await fill('NIC number','123456789V');
  await click('District: Select district'); await wait('document.body.innerText.includes("Choose your district")');
  await shot('district-picker'); await click('Colombo');
  await click('Continue'); await wait('document.body.innerText.includes("Your blood group")'); await layouts('registration-blood-group');
  assert.equal(await evaluate(`document.querySelector('[aria-label="Continue"]').getAttribute('aria-disabled')`),'true');
  await click('Continue'); assert.equal(count('/auth/send-otp'),0);
  await click('Blood group O-'); await click('Continue');
  await wait('document.body.innerText.includes("Check your inbox or spam folder.")'); await layouts('registration-code');
  assert.equal(await evaluate('document.querySelectorAll("input").length'),1);
  await click('Back'); await click('Continue'); await wait('document.body.innerText.includes("Verify your email")');
  assert.equal(count('/auth/send-otp'),1,'Going back reuses actual send timestamp');
  await fill('Six-digit verification code','123'); await click('Verify email');
  await wait('document.body.innerText.includes("Enter all 6 digits")'); assert.equal(count('/auth/verify-otp'),0);
  await fill('Six-digit verification code','123456'); await doubleClick('Verify email');
  await wait('document.body.innerText.includes("invalid or expired")'); assert.equal(count('/auth/verify-otp'),1);
  await doubleClick('Verify email'); await wait('document.body.innerText.includes("Secure your account")');
  assert.equal(count('/auth/verify-otp'),2); await layouts('registration-password');
  await click('Back'); await wait('document.body.innerText.includes("Email verified")');
  await click('Continue'); await wait('document.body.innerText.includes("Secure your account")');
  assert.equal(count('/auth/verify-otp'),2,'Returning to a verified step preserves the existing proof');
  await fill('Password','weak'); await fill('Confirm password','weak'); await click('Create account');
  await wait('document.body.innerText.includes("Meet all password requirements")'); assert.equal(count('/auth/register'),0);
  await fill('Password','Preview1!'); await fill('Confirm password','different'); await click('Create account');
  await wait('document.body.innerText.includes("Passwords do not match")'); assert.equal(count('/auth/register'),0);
  await fill('Confirm password','Preview1!'); await click('Create account');
  await wait('document.body.innerText.includes("confirm its map pin before registering")');
  assert.equal(count('/auth/register'),0);
  await fill('Home address','Test Home Road');
  await evaluate('window.tapHomeMap({latLng:{lat:()=>6.68,lng:()=>80.4}})');
  await wait(`document.querySelector('[aria-label="Home address"]').value === 'Test Home Road' && [...document.querySelectorAll('[role="button"]')].some(n => n.textContent === 'Confirm home location' && n.getAttribute('aria-disabled') !== 'true')`);
  await click('Confirm home location');
  await wait('document.body.innerText.includes("Home location confirmed")');
  await doubleClick('Create account');
  await wait('document.body.innerText.includes("BloodLink is temporarily unavailable")'); assert.equal(count('/auth/register'),1);
  await delay(900); assert.equal(count('/auth/register'),1,'Uncertain registration is not replayed');
  await doubleClick('Create account'); await wait('document.body.innerText.includes("Your account is ready")');
  assert.equal(count('/auth/register'),2); await layouts('registration-success');
  const registration = calls.find(call => call.route === '/auth/register').body;
  assert.equal(registration.address,'Test Home Road'); assert.equal(registration.homeLocationConfirmed,true);
  assert.equal(registration.latitude,6.68); assert.equal(registration.longitude,80.4);
  assert.equal(registration.bloodGroup,'O-'); assert.equal(registration.phone,'+94771234567');
  assert.equal(registration.dob,undefined); assert.equal(registration.documentUrl,undefined);
  assert.equal(registration.registrationToken,'qa-registration-proof');
  assert.ok(await evaluate('document.body.innerText.includes("Not verified")'));
  await click('Go to dashboard'); await home(); await fresh();
  await click('Log In'); await click('Forgot password?'); await layouts('recovery-email');
  await fill('Email address','invalid'); await click('Send verification code'); assert.equal(count('/auth/forgot-password'),0);
  await fill('Email address','preview@example.test'); await doubleClick('Send verification code');
  await wait('document.body.innerText.includes("Check your email")'); assert.equal(count('/auth/forgot-password'),1);
  await layouts('recovery-code');
  assert.equal(await evaluate('document.querySelectorAll("input").length'),1);
  assert.equal(await evaluate('/14:59|15 min/.test(document.body.innerText)'),false);
  await fill('Six-digit verification code','123456'); await doubleClick('Verify code');
  await wait('document.body.innerText.includes("invalid or expired")'); assert.equal(count('/auth/verify-reset-otp'),1);
  console.log('PASS: login, registration, proof payloads, pending-write guards, restore/expired-session routing, nine layouts in progress; waiting for the real resend cooldown.');
  await wait(`document.querySelector('[aria-label="Resend code"]')`);
  await doubleClick('Resend code'); await wait('document.body.innerText.includes("A new code has been requested")');
  assert.equal(count('/auth/forgot-password'),2);
  assert.equal(await evaluate(`document.querySelector('[aria-label="Six-digit verification code"]').value`),'');
  await fill('Six-digit verification code','123456'); await doubleClick('Verify code');
  await wait('document.body.innerText.includes("Create a new password")'); await layouts('recovery-password');
  await fill('New password','Abcdef1 '); await fill('Confirm new password','Abcdef1 '); await click('Reset password');
  await wait('document.body.innerText.includes("Meet all password requirements")'); assert.equal(count('/auth/reset-password'),0);
  await fill('New password','Preview1!'); await fill('Confirm new password','different'); await click('Reset password');
  await wait('document.body.innerText.includes("Passwords do not match")'); assert.equal(count('/auth/reset-password'),0);
  await fill('Confirm new password','Preview1!'); await doubleClick('Reset password');
  await wait('document.body.innerText.includes("BloodLink is temporarily unavailable")'); assert.equal(count('/auth/reset-password'),1);
  await delay(900); assert.equal(count('/auth/reset-password'),1,'Uncertain reset is not replayed');
  await doubleClick('Reset password'); await wait('document.body.innerText.includes("Password updated")');
  assert.equal(count('/auth/reset-password'),2); await layouts('recovery-success');
  assert.equal(calls.find(call=>call.route==='/auth/reset-password').body.resetToken,'qa-reset-proof');
  await click('Back to sign in'); await wait('document.body.innerText.includes("Welcome back")');
  await click('Phone'); await fill('Mobile number','0771234567'); await fill('Password','Preview1!'); await click('Sign In'); await home();
  assert.equal(calls.filter(call=>call.route==='/auth/login').at(-1).body.phone,'+94771234567');
  assert.deepEqual(errors,[],'No browser exceptions'); assert.deepEqual(unexpected,[],'No unexpected remote requests');
  console.log('PASS: all nine screens at 320/390/430px, email/phone login, password visibility/policy/confirmation, OTP paste/resend/invalid input, pending states, failure/retry, registration/reset proof contracts, success, and restored/expired sessions. All API responses were synthetic and intercepted.');
} finally {
  socket?.close();browser.kill();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  if(path.dirname(path.resolve(profile))===output && path.basename(profile).startsWith('chrome-'))await fs.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(()=>{});
}
