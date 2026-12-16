// Run after: npx expo export --platform web --output-dir ../.qa-private/mobile-map-export
// Default mode simulates Google SDK behavior. MAPS_LIVE=1 loads the real SDK/key.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';

const live = process.env.MAPS_LIVE === '1';
const profileCheck = process.argv.includes('--profile');
const signOutCheck = process.argv.includes('--sign-out');
let logoutMode = 'success', logoutCalls = 0;
const activityCheck = process.argv.includes('--activity');
const inboxCheck=process.argv.includes('--inbox');
let pageCheck=false, holdInbox=false, releaseInbox;
let healthReads=0, failReadAll=true, failInbox=false;
const ago=minutes=>new Date(Date.now()-minutes*60000).toISOString();
const detailsCheck = process.argv.includes('--details');
const responses = [];
let offline = false;
let approved = detailsCheck || inboxCheck, accepted = false, donationRecorded = false, noticeRead = false, responseFailures = 1;
let intervalRestricted = false;
const acceptance = () => ({canAccept:!intervalRestricted,nextEligibleDate:'2027-03-10',acceptanceBlockedReason:intervalRestricted?'Your recorded donation interval has not passed. You can accept from 2027-03-10. See your recorded interval in Profile.':null});
const clearedNotices=new Set(),extraNotices=[],noticeReadCalls=[];
let clearFailures=1;
if(inboxCheck)extraNotices.push(
 {id:'9',category:'doctor',kind:'health_advisory',title:'Confidential health message',body:'Generic preview only',hasPrivateMessage:true,isRead:false,createdAt:ago(5)},
 {id:'8',category:'system',kind:'community_impact',title:'Donation recorded',body:'Ratnapura Blood Bank has updated your donation history.',isRead:false,createdAt:ago(15)},
 {id:'7',category:'system',kind:'profile_synced',title:'Blood group verified',body:'An administrator has approved your blood group document.',isRead:true,createdAt:ago(1440)},
 {id:'6',category:'system',kind:'health_advisory',title:'Donation interval reminder',body:'Your recorded donation interval has passed. Staff will assess eligibility before a donation.',isRead:true,createdAt:ago(4320)}
);
const inbox=()=>approved?[{id:'10',kind:'critical_need',category:'urgent',title:'Blood donation request',body:'Open BloodLink for details.',requestId:'8',createdAt:inboxCheck?ago(1):'2026-12-10T08:00:00Z',isRead:noticeRead,location:'Ratnapura'},...extraNotices].filter(n=>!clearedNotices.has(n.id)):[];
const alert = { id: '8', verifiedInstitution:true, collectedUnits:1, acceptedDonors:2, bloodGroups:['O+', 'O-'], status:'Active',
  expiresAt:new Date(Date.now()+3600000).toISOString(), location:{latitude:6.6879008,longitude:80.3922472}, hospitalName: 'Ratnapura Blood Bank', distance: '2.3 km away', timeAgo: 'Just now', bloodGroup: 'O+ Positive', unitsNeeded: 3, isUrgent: true, type: 'urgent', priority: 'Emergency', address: 'Hospital Road', contactNumber: '+94771234567' };
const mission = { id: '8', hospitalName: 'Ratnapura Blood Bank', address: 'Hospital Road', location: { latitude: 6.6879008, longitude: 80.3922472 }, unitDepartment: '', bloodGroup: 'O+ Positive', unitsNeeded: 3, estimatedArrival: 'Contact the institution', status: 'En Route', coordinatorName: 'Donation coordinator', coordinatorPhone: '+94771234567', fastPassToken: '#BL-8', steps: [] };
const feed = () => ({ donorInitials: 'QA', donorName: 'Map Test Donor', unreadAlertsCount: approved && !accepted && !donationRecorded ? 1 : 0, unreadNotificationsCount: inbox().filter(n=>!n.isRead).length, activeCount: accepted && !donationRecorded ? 1 : 0, alerts: approved && !accepted && !donationRecorded ? [{...alert,...acceptance()}] : [], activeMission: accepted && !donationRecorded ? mission : null, emptyState: { title: donationRecorded ? 'Recorded donation interval has not passed' : 'No matching requests right now', message: 'Only open, approved requests matching your profile appear here.' } });
const root = path.resolve('../.qa-private/mobile-map-export');
const output = path.resolve('../.qa-private/mobile-map-review');
const port = Number(process.env.MAP_TEST_PORT || 8081);
const previewUrl = process.env.MAP_PREVIEW_URL;
if (previewUrl) assert.ok(['localhost', '127.0.0.1'].includes(new URL(previewUrl).hostname), 'Existing preview must be local');
const chromium = process.env.CHROMIUM_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'bloodlink-map-browser-'));
await fs.mkdir(output, { recursive: true });
const server = http.createServer(async (req, res) => {
  const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname.replace(/\/$/, '/index.html'));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  try {
    const content = await fs.readFile(file);
    res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.ttf': 'font/ttf', '.jpg': 'image/jpeg' })[path.extname(file)] || 'application/octet-stream');
    res.end(content);
  } catch { res.writeHead(404).end(); }
});
if (!previewUrl) await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
const browser = spawn(chromium, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--remote-allow-origins=*', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let socket;
const banks = [
  { id: '7', name: 'Ratnapura Blood Bank', type: 'bloodbank', district: 'Ratnapura', address: 'Hospital Road', phone: '+94771234567', department: null, latitude: 6.6879008, longitude: 80.3922472, distanceKm: 2.3, stocks: [{ bloodGroup: 'O+', units: 5, status: 'Low', updatedAt: '2026-12-10T04:00:00Z' }] },
  { id: '12', name: 'Jaffna Blood Bank', type: 'bloodbank', district: 'Jaffna', address: 'Hospital entrance', phone: null, department: null, latitude: 9.668, longitude: 80.008, distanceKm: 360, stocks: [] },
  { id: '13', name: 'Unmapped Blood Bank', type: 'bloodbank', district: 'Colombo', address: 'No saved pin', phone: null, department: null, latitude: null, longitude: null, distanceKm: null, stocks: [] },
  { id: '8', name: 'Balangoda Blood Bank', type: 'bloodbank', district: 'Ratnapura', address: 'Balangoda Hospital Road', phone: '+94772345678', department: null, latitude: 6.65, longitude: 80.69, distanceKm: 32, stocks: [{ bloodGroup: 'O+', units: 52, status: 'Normal', updatedAt: '2026-12-10T04:00:00Z' }] },
];
const savedProfile = { id: '1', fullName: 'Map Test Donor', phone: '+94771234567', district: 'Ratnapura',
  donorSince: '2025-01-01', bloodGroup: 'O+', isAvailable: true, totalDonations: 4,
  lastDonationDate: '2026-01-01', lastDonationPlace: 'District Blood Bank', bloodGroupVerification: 'approved',
  nicNumber: 'test-nic', nicVerified: false, document: null };
let profileFailures = 0, accountRefreshes = 0;
const profileWrites = [];
try {
  let debugPort;
  for (let i = 0; i < 100; i++) {
    const content = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
    if (content) { debugPort = Number(content.split('\n')[0]); break; } await delay(200);
  }
  assert.ok(debugPort, 'Chrome started');
  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl.replace('localhost', '127.0.0.1'));
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0; const pending = new Map(), errors = [], mapErrors = [];
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id; const timer = setTimeout(() => { pending.delete(requestId); reject(new Error(`Browser command timed out: ${method}`)); }, 20000);
    pending.set(requestId, { resolve, reject, timer }); socket.send(JSON.stringify({ id: requestId, method, params }));
  });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.consoleAPICalled') {
      for (const arg of message.params.args) {
        const code = typeof arg.value === 'string' && arg.value.match(/\b(\w+MapError)\b/);
        if (code) mapErrors.push(code[1]);
        if (typeof arg.value === 'string' && arg.value.includes('Unexpected text node')) errors.push('Unexpected text node in React Native View');
      }
    }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    if (message.method === 'Fetch.requestPaused') {
      const { requestId, request } = message.params;
      const route = new URL(request.url).pathname.replace(/^\/api/, '');
      let response = {}, status = 200;
      if (request.method === 'OPTIONS') response = {};
      else if (route === '/auth/logout') {
        logoutCalls++;
        assert.equal(JSON.parse(request.postData).refreshToken, 'qa-refresh');
        if (logoutMode === 'stalled') return;
        if (logoutMode === 'failed') { status = 503; response = { error: 'Unavailable' }; }
      }
      else if (route === '/auth/login') response = { accessToken: 'qa-access', refreshToken: 'qa-refresh', user: { id: 1, role: 'donor', email: 'qa@example.test', status: 'active' } };
      else if (route === '/donors/banks') response = { banks, donorInitials: 'QA' };
      else if (route === '/requests/me' && offline) { void send('Fetch.failRequest',{requestId,errorReason:'InternetDisconnected'}); return; }
      else if (route === '/requests/me') response = feed();
      else if (route === '/requests/8/respond' || route === '/donors/requests/8/respond') {
        const decision = JSON.parse(request.postData).status;
        responses.push(decision);
        if (decision === 'declined') { approved=false; response={success:true}; }
        else if (responseFailures) { responseFailures--; status = 503; response = { error: 'Unavailable' }; }
        else { accepted = true; response = { success: true }; }
      }
      else if (route === '/donors/me/donations') response = { donorName: 'Map Test Donor', summary: { bloodGroup: 'O+', totalDonations: donationRecorded ? 1 : 0, totalVolumeMl: donationRecorded ? 450 : 0 }, records: donationRecorded ? [{ id: 'don-1', hospitalName: 'Ratnapura Blood Bank', donatedAt: '2026-12-10', donationType: 'Whole Blood', volumeMl: 450, status: 'verified' }] : [] };
      else if(route==='/notifications'&&holdInbox){
        releaseInbox=()=>send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'*'}],body:Buffer.from(JSON.stringify(inbox())).toString('base64')});
        return;
      }
      else if(route==='/notifications'&&failInbox){status=503;response={error:'Unavailable'};}
      else if (route === '/notifications' && pageCheck) {
        const query=new URL(request.url).searchParams;
        const before=Number(query.get('before')||100);
        response=Array.from({length:28},(_,i)=>({id:String(99-i),kind:'community_impact',category:'system',title:'Donation update '+(i+1),body:'Synthetic update',createdAt:ago(i+2),isRead:true}))
          .filter(n=>Number(n.id)<before).slice(0,Number(query.get('limit')));
      }
      else if (route === '/notifications') response=inbox();
      else if(inboxCheck&&route==='/notifications/read-all'&&failReadAll){failReadAll=false;status=503;response={error:'Unavailable'};}
      else if(route==='/notifications/9/health-message'){
        healthReads++;
        response={alert:{id:23,subject:'Follow-up information about your recent donation and screening appointment',institution:'Ratnapura Blood Bank',severity:'Moderate',screening_status:'Follow-up required',alert_status:'Published',message:'Private test message. '+('Synthetic screening information for layout testing. '.repeat(6)),follow_up_instructions:'Synthetic follow-up instructions.',donation_date:'2026-11-08',acknowledgement_status:'Unacknowledged'}};
      }
      else if(route==='/donors/me/health-alerts/23/acknowledge')response={alert:{id:23,acknowledged_at:ago(0),acknowledgement_status:'Acknowledged'}};
      else if (/^\/notifications\/\d+\/clear$/.test(route) || route==='/notifications/clear-all') {
        if(clearFailures){clearFailures--;status=503;response={error:'Unavailable'};}
        else {const id=route.split('/')[2];if(id==='clear-all'){const {throughId}=JSON.parse(request.postData);inbox().filter(n=>Number(n.id)<=throughId).forEach(n=>clearedNotices.add(n.id));}else clearedNotices.add(id);response={success:true};}
      }
      else if (/^\/notifications\/\d+\/read$/.test(route) || route === '/notifications/read-all') { const id=route.split('/')[2];noticeReadCalls.push(id);if(id==='10'||id==='read-all')noticeRead=true;extraNotices.forEach(n=>{if(n.id===id||id==='read-all')n.isRead=true;});response = { success: true }; }
      else if (route === '/donors/me') {
        if (request.method === 'PATCH') {
          if (profileFailures) { profileFailures--; status = 503; response = { error: 'Your changes could not be saved. Please try again.' }; }
          else { const changes = JSON.parse(request.postData); profileWrites.push(changes); Object.assign(savedProfile, changes); response = { ...savedProfile }; }
        } else response = { ...savedProfile };
      }
      else if (route === '/auth/me') { accountRefreshes++; response = { user: { id: 1, email: 'qa@example.test', status: 'active', role: 'donor', fullName: savedProfile.fullName } }; }
      else if (route === '/donors/home') response = { donor: { name: 'Map Test Donor', initials: 'QA', isVerified: true, bloodGroup: 'O+', rhGroup: '+', authorityVerified: true, lastDonationDate: '', nextEligibleStatus: 'Interval passed', qualificationInterval: '90 days', totalDonations: donationRecorded ? 1 : 0, monthlyGain: donationRecorded ? 1 : 0, urgentRequestsCount: feed().alerts.length, matchedRequestsCount: feed().alerts.length, unreadNotificationsCount: feed().unreadNotificationsCount }, emergencyMatch: approved && !donationRecorded ? { ...acceptance(), requestId: '8', hospitalName: 'Ratnapura Blood Bank', bloodGroup: 'O+', distance: '2.3 km away', details: '3 units requested', requiredUnits: 3, status: accepted ? 'en_route' : 'available' } : null, requests: [] };
      void send('Fetch.fulfillRequest', { requestId, responseCode: status, responseHeaders: [
        { name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: '*' },
        { name: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization' }, { name: 'Access-Control-Allow-Methods', value: 'GET, POST, PATCH, OPTIONS' },
      ], body: Buffer.from(JSON.stringify(response)).toString('base64') }).catch(error => errors.push(error.message));
    }
    if (message.id && pending.has(message.id)) {
      const work = pending.get(message.id); pending.delete(message.id); clearTimeout(work.timer);
      if (message.error) work.reject(new Error(message.error.message)); else work.resolve(message.result);
    }
  };
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description?.split('\n')[0] || result.exceptionDetails.text);
    return result.result.value;
  };
  const wait = async expression => {
    for (let i = 0; i < 450; i++) { if (await evaluate(`Boolean(${expression})`)) return; await delay(100); }
    throw new Error('Timed out: ' + expression + '\n' + await evaluate('document.body.innerText'));
  };
  const click = async label => {
    await evaluate(`(() => { const nodes = [...document.querySelectorAll('[role="button"],button,[role="tab"],[tabindex="0"]')]; const node = nodes.find(n => n.getAttribute('aria-label') === ${JSON.stringify(label)} || n.textContent.trim() === ${JSON.stringify(label)}); if (!node) throw new Error('Missing button: ' + ${JSON.stringify(label)}); node.click(); })()`);
    await delay(150);
  };
  const fill = (selector, value) => evaluate(`(() => { const node = document.querySelector(${JSON.stringify(selector)}); const prototype = node.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype,'value').set.call(node,${JSON.stringify(value)}); node.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  const shot = async name => { await delay(400); const result = await send('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(output, name + '.png'), Buffer.from(result.data, 'base64')); };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Fetch.enable', { patterns: [
    { urlPattern: 'https://api.bloodlink.lk/api/*' },
    { urlPattern: 'http://*:4000/api/*' },
  ] });
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1000, deviceScaleFactor: 1, mobile: false });
  let setup = `window.qaDirections = null; window.open = url => { window.qaDirections = url; return null; };`;
  setup += `Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition(success) {
    success({ coords: { latitude: 6.72, longitude: 80.41, accuracy: 12 }, timestamp: Date.now() });
  } } });`;
  if (!live) setup += `
    window.qaMaps = { markers: [], maps: [] };
    window.google = { maps: {
      Map: class { constructor(element) { element.dataset.mapRendered = 'true'; window.qaMaps.maps.push(this); } addListener(name, handler) { this[name] = handler; return { remove() {} }; } fitBounds(bounds) { this.bounds = bounds.points; } panTo(point) { this.centre = point; } setZoom(zoom) { this.zoom = zoom; } },
      LatLngBounds: class { points = []; extend(point) { this.points.push(point); } },
      marker: { AdvancedMarkerElement: class { constructor(options) { Object.assign(this, options); window.qaMaps.markers.push(this); } addListener(name, handler) { this[name] = handler; return { remove() {} }; } addEventListener(name, handler) { this.click = handler; } removeEventListener() {} } },
      importLibrary: async () => ({ Geocoder: class { async geocode() { return { results: [{ place_id: 'test-home', formatted_address: 'TEST ONLY Home Lane, Ratnapura', geometry: { location: { lat: () => 6.6858, lng: () => 80.4036 } } }] }; } } })
    } };
  `;
  await send('Page.addScriptToEvaluateOnNewDocument', { source: setup });
  await send('Page.navigate', { url: previewUrl || `http://127.0.0.1:${port}` });
  await wait('document.body.innerText.includes("Log In")'); await click('Log In'); await click('Email');
  await fill('[aria-label="Email address"]', 'qa@example.test'); await fill('[aria-label="Password"]', 'MapTest123!'); await click('Sign In');
  await wait('document.querySelector(\'[role="tab"][aria-label="Banks"]\')');
  if(inboxCheck){
    holdInbox=true;
    await click('Notifications, 3 unread');
    await wait('document.body.innerText.includes("Loading notifications")');
    await shot('inbox-loading');
    holdInbox=false;await releaseInbox();
    await wait('document.body.innerText.includes("Emergency request")');
    for(const [width,height,deviceScaleFactor] of [[390,844,1],[320,568,1],[430,932,2],[390,1510,1]]){
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile:false});
      await shot('inbox-'+height);
      assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'));
    }
    assert.equal(healthReads,0);
    assert.ok(await evaluate('["Today","Yesterday","Earlier","3 unread"].every(t=>document.body.innerText.includes(t))'));
    assert.ok(!await evaluate('document.body.innerText.includes("Private test message")'));
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:568,deviceScaleFactor:1,mobile:false});
    await click('Health'); await click('View health alert');
    await wait('document.body.innerText.includes("Private test message")');
    await shot('inbox-health');
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:1060,deviceScaleFactor:1,mobile:false});
    await shot('inbox-health-full');
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:568,deviceScaleFactor:1,mobile:false});
    await click('Acknowledge receipt of health alert');await wait('document.body.innerText.includes("Receipt acknowledged")');
    await click('Close health alert'); await click('All');
    assert.equal(healthReads,1);assert.deepEqual(noticeReadCalls,['9']);
    await wait('document.body.innerText.includes("2 unread")');
    await click('Mark all notifications as read');
    await wait('document.body.innerText.includes("Could not mark all")');
    assert.ok(await evaluate('document.body.innerText.includes("2 unread")'));
    await click('Mark all notifications as read');await wait('!document.body.innerText.includes("unread")');
    await shot('inbox-read');
    await click('View request');await wait('document.body.innerText.includes("Clinical requirements")');
    assert.ok(await evaluate('document.body.innerText.includes("#BL-8")'));
    await click('Home');await wait('document.body.innerText.includes("Welcome back")');
    failInbox=true;
    await click('Notifications, 0 unread');await wait('document.body.innerText.includes("Try again")');
    await shot('inbox-error');failInbox=false;
    await click('Try again');await wait('document.body.innerText.includes("View history")');
    await click('View history');await wait('document.body.innerText.includes("No donations recorded yet")');
    await click('Home');await wait('document.body.innerText.includes("Welcome back")');
    await click('Notifications, 0 unread');await wait('document.body.innerText.includes("View profile")');
    await click('View profile');await wait('document.querySelector(\'[aria-label="Edit profile"]\')');
    await click('Home');await wait('document.body.innerText.includes("Welcome back")');
    extraNotices.push({id:'11',kind:'critical_need',category:'urgent',requestId:'99',title:'Blood donation request',createdAt:ago(0),isRead:true});
    await click('Notifications, 0 unread');await wait('document.body.innerText.includes("no longer in your available matches")');
    await click('View request');await wait('document.body.innerText.includes("no longer available to you")');
    assert.ok(!await evaluate('document.body.innerText.includes("Accept request & coordinate")'));
    await click('Home');await wait('document.body.innerText.includes("Welcome back")');
    approved=false;await click('Notifications, 0 unread');await wait('document.body.innerText.includes("No notifications here")');
    await shot('inbox-empty');
    await click('Go back');await wait('document.body.innerText.includes("Welcome back")');
    pageCheck=true;
    await click('Notifications, 0 unread');await wait('document.body.innerText.includes("Load earlier notifications")');
    assert.ok(!await evaluate('document.body.innerText.includes("Donation update 26")'));
    failInbox=true;
    await click('Load earlier notifications');await wait('document.body.innerText.includes("Try again")');
    assert.ok(await evaluate('document.body.innerText.includes("Donation update 25")'));
    failInbox=false;await click('Try again');await wait('document.body.innerText.includes("Donation update 28")');
    assert.equal(await evaluate('document.body.innerText.split("Donation update ").length-1'),28);
    assert.ok(!await evaluate('document.body.innerText.includes("Load earlier notifications")'));
    assert.deepEqual(errors,[]);
    console.log('PASS: inbox grouping, compact and high-density layouts, confidential detail, acknowledgement, read failure and retry, request ID, history, error and empty states');
  } else if (detailsCheck) {
    const open = async () => {
      await click('Requests');
      await wait('document.body.innerText.includes("Ratnapura Blood Bank")');
      await click('View details and respond to Ratnapura Blood Bank');
      await wait('document.body.innerText.includes("Clinical requirements")');
    };
    await open();
    assert.ok(await evaluate('document.body.innerText.includes("1 collected") && document.body.innerText.includes("2 remaining")'));
    assert.ok(await evaluate('document.querySelector(\'[role="tab"][aria-label="Requests"]\').getAttribute("aria-selected")==="true"'));
    for (const [width,height] of [[390,844],[430,932],[320,568]]) {
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      await shot('request-'+width);
      assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    }
    await click('Open Maps');
    const url = new URL(await evaluate('window.qaDirections'));
    assert.equal(url.searchParams.get('destination'),'6.6879008,80.3922472');
    assert.equal(url.searchParams.get('origin'),'6.72,80.41');
    await evaluate('document.querySelector(\'[aria-label="Unable to donate right now"]\').scrollIntoView({block:"end"})');
    await shot('request-actions-small');
    await click('Back to requests');
    const original = {...alert};
    Object.assign(alert, {
      hospitalName: 'Ratnapura Regional Hospital and District Blood Donation Centre',
      department: 'Emergency and critical care department',
      patientCase: 'Synthetic clinical description. '.repeat(8),
      status: 'Cancelled',
    });
    await open();
    await wait('document.body.innerText.includes("This request has been cancelled.")');
    assert.equal(await evaluate('document.querySelector(\'[aria-label="Accept request & coordinate"]\')'),null);
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    await shot('request-unavailable');
    await click('Back to requests');
    delete alert.department;
    delete alert.patientCase;
    Object.assign(alert,original);
    await click('View details and respond to Ratnapura Regional Hospital and District Blood Donation Centre');
    await wait('document.body.innerText.includes("Ratnapura Blood Bank")');
    await click('Back to requests');
    offline = true;
    await open();
    await wait('document.body.innerText.includes("Try again")');
    await shot('request-offline');
    await click('Accept request & coordinate');
    assert.deepEqual(responses,[]);
    offline = false;
    await click('Try again');
    await wait('!document.body.innerText.includes("Try again")');
    await click('Unable to donate right now'); await click('Cancel');
    assert.deepEqual(responses,[]);
    await click('Unable to donate right now'); await click('Decline request');
    await wait('document.body.innerText.includes("No matching requests right now")');
    assert.deepEqual(responses,['declined']);
    assert.equal(accepted,false);
    assert.deepEqual(errors, []);
    console.log('PASS: request details, collection progress, selected tab, responsive layouts, Maps, cancel and decline');
  } else {
  await click('Banks');
  await wait('document.body.innerText.includes("Blood bank map")');
  await wait(live ? 'document.querySelector(".gm-style") || document.body.innerText.includes("map is unavailable")' : 'window.qaMaps.markers.filter(m=>m.map).length === 3');
  if (live) {
    await delay(4000);
    await shot('live-google-map');
    console.log('Live map check:', JSON.stringify(await evaluate(`({ scriptPresent: !!document.querySelector('script[src*="maps.googleapis.com/maps/api/js"]'), sdkPresent: !!window.google?.maps, mapRendered: !!document.querySelector('.gm-style') })`)));
    assert.equal(await evaluate('document.body.innerText.includes("map is unavailable") || document.body.innerText.includes("could not load")'), false, 'Real Google Maps key loads successfully for this origin; Google diagnostic: ' + (mapErrors.join(', ') || 'none'));
    assert.ok(await evaluate('!!document.querySelector(".gm-style")'), 'Google Maps renders the map');
    assert.equal(await evaluate(`(() => { const marker = document.querySelector('gmp-advanced-marker[title="Jaffna Blood Bank"]'); if (!marker) return false; marker.dispatchEvent(new Event('gmp-click')); return true; })()`), true, 'Real Google marker is accessible and selectable');
    await wait('document.querySelector(\'[aria-label="Get directions to Jaffna Blood Bank"]\')');
  } else {
    const positions = await evaluate('window.qaMaps.markers.filter(m=>m.map).map(m=>m.position)');
    assert.deepEqual(positions, [{ lat: banks[0].latitude, lng: banks[0].longitude }, { lat: banks[1].latitude, lng: banks[1].longitude }, { lat: banks[3].latitude, lng: banks[3].longitude }]);
    await evaluate('window.qaMaps.markers.filter(m=>m.map).find(m=>m.title==="Jaffna Blood Bank").click()');
  }
  await click('View Jaffna Blood Bank on map');
  await wait('document.querySelector(\'[aria-label="Get directions to Jaffna Blood Bank"]\')');
  await click('Get directions to Jaffna Blood Bank');
  const directions = new URL(await evaluate('window.qaDirections'));
  assert.equal(directions.searchParams.get('origin'), '6.72,80.41');
  assert.equal(directions.searchParams.get('destination'), '9.668,80.008');
  await click('Choose blood bank'); await click('Select Ratnapura Blood Bank');
  await wait('document.querySelector(\'[data-testid="selected-bank-name"]\')?.textContent === "Ratnapura Blood Bank"');
  assert.ok(await evaluate('document.querySelector(\'[data-testid="selected-bank-stock"] [data-testid="stock-O+"]\').textContent.includes("5 units")'));
  assert.equal(await evaluate('!!document.querySelector(\'[data-testid="bank-record-8"]\')'), false, 'Selecting Ratnapura excludes the separate Balangoda record');
  assert.equal(await evaluate('document.querySelectorAll(\'[data-testid="selected-bank-stock"] > div\').length'), 8, 'All blood groups are shown');
  await shot('ratnapura-stock-mobile');
  await click('Choose blood bank'); await click('Select Balangoda Blood Bank');
  await wait('document.querySelector(\'[data-testid="selected-bank-name"]\')?.textContent === "Balangoda Blood Bank"');
  assert.ok(await evaluate('document.querySelector(\'[data-testid="selected-bank-stock"] [data-testid="stock-O+"]\').textContent.includes("52 units")'));
  assert.ok(await evaluate('document.querySelector(\'[data-testid="selected-bank-stock"] [data-testid="stock-A+"]\').textContent.includes("Not reported")'), 'Missing stock is not shown as zero');
  await click('Show all blood banks');
  await wait('document.querySelectorAll(\'[data-testid^="bank-record-"]\').length === 4');
  assert.equal(await evaluate('!!document.querySelector(\'[data-testid="selected-bank-stock"]\')'), false, 'All banks has no arbitrary selected-bank stock');
  await click('Open filters'); await click('District: Ratnapura'); await click('Apply filters');
  await wait('document.querySelectorAll(\'[data-testid^="bank-record-"]\').length === 2');
  assert.ok(await evaluate('!!document.querySelector(\'[data-testid="bank-record-7"]\') && !!document.querySelector(\'[data-testid="bank-record-8"]\')'), 'District filtering keeps each bank as its own record');
  await click('Choose blood bank'); await click('Select Jaffna Blood Bank');
  await wait('document.querySelector(\'[data-testid="selected-bank-name"]\')?.textContent === "Jaffna Blood Bank"');
  await fill('input[placeholder="Search bank, district, address..."]', 'Ratnapura');
  await wait('document.querySelectorAll(\'[data-testid^="bank-record-"]\').length === 2');
  if (!live) await wait('window.qaMaps.markers.filter(m=>m.map).length === 2');
  await fill('input[placeholder="Search bank, district, address..."]', 'No such institution');
  await wait('document.body.innerText.includes("No blood banks match these filters.")');
  assert.equal(await evaluate('!!document.querySelector(\'[aria-label^="Get directions to"]\')'), false, 'Empty filters do not show an unrelated bank');
  await fill('input[placeholder="Search bank, district, address..."]', '');
  if (!live) await wait('window.qaMaps.markers.filter(m=>m.map).length === 3');
  for (const width of [320, 390, 768, 1280]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: false });
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'Bank map fits viewport');
  }
  await shot(live ? 'live-map-desktop' : 'map-browser-regression');
  if (activityCheck) {
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1000, deviceScaleFactor: 1, mobile: false });
    await click('History'); await wait('document.body.innerText.includes("No donations recorded yet")');
    assert.equal(await evaluate('document.body.innerText.includes("Sabaragamuwa General Hospital")'), false, 'No sample history');
    await click('Home'); await wait('document.body.innerText.includes("Welcome back")');
    await click('Notifications, 0 unread'); await wait('document.body.innerText.includes("No notifications here")');
    await click('Go back'); await wait('document.body.innerText.includes("Welcome back")');
    approved = true; intervalRestricted = true;
    await wait('document.body.innerText.includes("EMERGENCY MATCH")');
    await wait('document.querySelector(\'[role="tab"][aria-label="Requests"]\')?.textContent.includes("1")');
    await shot('approved-emergency-home');
    await click('View Request');
    await wait('document.querySelector(\'[aria-label="View details for Ratnapura Blood Bank"]\')');
    await click('View details for Ratnapura Blood Bank');
    await wait('document.querySelector(\'[aria-label="Acceptance unavailable"]\')?.getAttribute("aria-disabled")==="true"');
    await click('Acceptance unavailable');
    assert.equal(responseFailures,1,'Blocked request acceptance never sends an API request');
    await shot('interval-blocked-request');await click('Back to requests');
    intervalRestricted=false;
    await click('Home');await wait('document.body.innerText.includes("Respond Now")');
    await click('Requests');await wait('document.querySelector(\'[aria-label="View details and respond to Ratnapura Blood Bank"]\')');
    await click('Home');await wait('document.body.innerText.includes("Welcome back")');
    console.log('PASS: interval-restricted requests remain visible; home and Requests disable acceptance; testing metadata enables acceptance again');
    await click('Notifications, 1 unread'); await wait('document.body.innerText.includes("Emergency request")');
    assert.equal(await evaluate('document.body.innerText.includes("Critical O- Blood Alert")'), false, 'No sample notifications');
    await click('View request'); await wait('document.body.innerText.includes("Clinical requirements")');
    await click('Accept request & coordinate');
    await wait('document.querySelector(\'[role="alert"]\')?.textContent.includes("temporarily unavailable")');
    assert.equal(accepted, false, 'Failed response never creates a mission');
    await click('Accept request & coordinate');
    await wait('document.body.innerText.includes("#BL-8")');
    await evaluate('window.qaDirections = null');
    await click('Get directions to hospital');
    const activeDirections = new URL(await evaluate('window.qaDirections'));
    assert.equal(activeDirections.searchParams.get('origin'), '6.72,80.41');
    assert.equal(activeDirections.hostname, 'www.google.com');
    assert.equal(activeDirections.searchParams.get('destination'), '6.6879008,80.3922472', 'Active request Directions opens the saved bank pin directly');
    extraNotices.push({id:'11',kind:'community_impact',category:'system',title:'Attendance confirmed',body:'Synthetic attendance notice',createdAt:'2026-12-10T09:00:00Z',isRead:false});
    await click('Home');await wait('document.body.innerText.includes("Welcome back")');
    await evaluate('document.querySelector(\'[aria-label^="Notifications,"]\').click()');
    await wait('document.body.innerText.includes("Attendance confirmed")');
    await click('Clear notification: Attendance confirmed');await wait('document.body.innerText.includes("Clear this notification?")');
    await click('Cancel');assert.equal(clearedNotices.size,0);
    assert.equal(noticeReadCalls.includes('11'),false,'Clear control does not open or mark the notice read');
    await click('Clear notification: Attendance confirmed');await click('Clear notifications');
    await wait('document.querySelector(\'[role="alert"]\')?.textContent.includes("temporarily unavailable")');
    assert.equal(clearedNotices.has('11'),false,'Failed clearing keeps the notification');
    await shot('notification-clear-error');await click('Clear notifications');
    await wait('!document.body.innerText.includes("Clear this notification?")');assert.ok(clearedNotices.has('11'));
    await click('Clear all notifications');await wait('document.body.innerText.includes("Clear all notifications?")');
    extraNotices.push({id:'12',kind:'community_impact',category:'system',title:'New arrival',body:'Arrived after clear confirmation opened',createdAt:'2026-12-10T10:00:00Z',isRead:false});
    await shot('notification-clear-confirmation');await click('Clear notifications');
    await wait('document.body.innerText.includes("No notifications here")');assert.equal(clearedNotices.has('12'),false);
    await click('Go back');await wait('document.body.innerText.includes("Welcome back")');
    await evaluate('document.querySelector(\'[aria-label^="Notifications,"]\').click()');
    await wait('document.body.innerText.includes("New arrival")');
    assert.equal(await evaluate('document.body.innerText.includes("Attendance confirmed")'),false,'Cleared notices stay hidden after reopening');
    await shot('notification-new-arrival-retained');await click('Clear all notifications');await click('Clear notifications');
    await wait('document.body.innerText.includes("No notifications here")');
    assert.equal(accepted,true,'Clearing does not cancel the active mission');
    await click('Go back');await wait('document.body.innerText.includes("Welcome back")');
    await wait('document.querySelector(\'[aria-label="Notifications, 0 unread"]\')');
    console.log('PASS: clear-one cancellation, visible failure/retry, clear-all cutoff, new arrival retention, persisted clearing and unread reset preserve the active mission');
    await click('History'); await wait('document.body.innerText.includes("No donations recorded yet")');
    donationRecorded = true;
    await click('Home'); await wait('document.body.innerText.includes("Welcome back")');
    await click('History'); await wait('document.body.innerText.includes("1 recorded")');
    assert.ok(await evaluate('document.body.innerText.includes("Ratnapura Blood Bank")'));
    await shot('real-donation-history');
    console.log('PASS: approval appears while home stays open; live badge/inbox; failed acceptance remains failed; successful acceptance opens mission; only bank-confirmed history is shown');
  }
  if (profileCheck) {
    await click('Profile'); await wait('document.querySelector(\'[aria-label="Edit profile"]\')');
    assert.ok(await evaluate('document.body.innerText.includes("DONOR ID") && document.body.innerText.includes("#1")'), 'Profile shows the real server Donor ID');
    await click('Edit profile');
    await wait('document.querySelector(\'[aria-label="Full name"]\')');
    assert.equal(await evaluate('document.querySelector(\'[aria-label="Mobile number"]\').value'), savedProfile.phone);
    profileFailures = 1;
    await fill('[aria-label="Full name"]', 'Updated Profile Name'); await click('Save changes');
    await wait('document.querySelector(\'[role="alert"]\')?.textContent.includes("temporarily unavailable")');
    assert.equal(savedProfile.fullName, 'Map Test Donor', 'Failed save leaves persisted name unchanged');
    assert.equal(await evaluate('document.querySelector(\'[aria-label="Full name"]\').value'), 'Updated Profile Name', 'Failed save preserves the edit');
    await click('Save changes');
    await wait('!document.querySelector(\'[aria-label="Full name"]\') && document.querySelector(\'[aria-label="Edit profile"]\') && document.body.innerText.includes("Updated Profile Name")');
    assert.deepEqual(profileWrites, [{ fullName: 'Updated Profile Name' }], 'Name-only edit does not overwrite phone or district');
    assert.ok(accountRefreshes > 0, 'Account context is refreshed after saving');
    await click('Banks'); await wait('document.body.innerText.includes("Blood bank map")');
    await click('Profile'); await wait('document.querySelector(\'[aria-label="Edit profile"]\') && document.body.innerText.includes("Updated Profile Name")');
    await shot('profile-name-saved');
    await click('Edit home location');
    await wait('document.querySelector(\'[aria-label="Home address"]\') && document.body.innerText.includes("Find address on map")');
    await fill('[aria-label="Home address"]', 'TEST ONLY Home Lane, Ratnapura');
    await click('Save changes');
    await wait('document.querySelector(\'[role="alert"]\')?.textContent.includes("confirm its map pin")');
    assert.equal(profileWrites.length, 1, 'Unconfirmed home never reaches PATCH');
    await click('Find address on map');
    await wait('document.querySelector(\'[aria-label="Choose home address: TEST ONLY Home Lane, Ratnapura"]\')');
    assert.ok(await evaluate('window.qaMaps.markers.at(-1).position.lat === 6.6858 && window.qaMaps.maps.at(-1).zoom === 16'), 'Search immediately shows the top result on the map');
    await click('Choose home address: TEST ONLY Home Lane, Ratnapura');
    await click('Confirm home location');
    await evaluate('window.qaMaps.markers.at(-1).dragend({ latLng: { lat: () => 6.69, lng: () => 80.41 } })');
    await wait('document.body.innerText.includes("Type your address and select a home pin to confirm.")');
    await click('Save changes');
    await wait('document.querySelector(\'[role="alert"]\')?.textContent.includes("confirm its map pin")');
    await click('Confirm home location');
    profileFailures = 1;
    await click('Save changes');
    await wait('document.querySelector(\'[role="alert"]\')?.textContent.includes("temporarily unavailable")');
    assert.equal(profileWrites.length, 1, 'Failed home save leaves persisted profile unchanged');
    await click('Save changes');
    await wait('!document.querySelector(\'[aria-label="Home address"]\')');
    assert.deepEqual(profileWrites[1], { address: 'TEST ONLY Home Lane, Ratnapura', latitude: 6.69, longitude: 80.41, homeLocationConfirmed: true });
    await click('Edit home location');
    await wait('document.querySelector(\'[aria-label="Home address"]\')?.value === "TEST ONLY Home Lane, Ratnapura"');
    assert.ok(await evaluate('window.qaMaps.markers.at(-1).position.lat === 6.69 && window.qaMaps.markers.at(-1).position.lng === 80.41'), 'Saved home pin reloads');
    await shot('profile-home-location');
    console.log('PASS: Profile name save, visible failure, successful retry, account refresh and persistence across screen reloads');
  }
  if (signOutCheck) {
    for (const mode of ['success', 'failed', 'stalled']) {
      logoutMode = mode;
      await click('Profile'); await wait('document.querySelector(\'[aria-label="Edit profile"]\')');
      await click('Sign out'); await wait('document.body.innerText.includes("Sign out of BloodLink?")');
      await click('Cancel sign out');
      assert.equal(logoutCalls, ['success', 'failed', 'stalled'].indexOf(mode), 'Cancel does not log out');
      assert.equal(await evaluate('localStorage.getItem("bloodlink_access_token")'), 'qa-access');
      await click('Sign out'); await click('Confirm sign out');
      await wait('document.body.innerText.includes("Log In")');
      await delay(200);
      assert.equal(await evaluate('localStorage.getItem("bloodlink_access_token")'), null);
      assert.equal(await evaluate('localStorage.getItem("bloodlink_refresh_token")'), null);
      await send('Page.reload'); await wait('document.body.innerText.includes("Log In")');
      assert.equal(logoutCalls, ['success', 'failed', 'stalled'].indexOf(mode) + 1, 'One revocation attempt per sign-out');
      if (mode !== 'stalled') {
        await click('Log In'); await click('Email'); await wait('document.querySelector(\'[aria-label="Email address"]\')');
        await fill('[aria-label="Email address"]', 'qa@example.test'); await fill('[aria-label="Password"]', 'MapTest123!'); await click('Sign In');
        await wait('document.querySelector(\'[role="tab"][aria-label="Profile"]\')');
      }
    }
    console.log('PASS: sign-out confirmation/cancel, token removal, reload, re-login, server failure and stalled server');
  }
  assert.deepEqual(errors, [], 'No browser exceptions');
  console.log(`PASS: ${live ? 'Live Google Maps' : 'Map SDK regression'}: saved pins, selection, exact directions, filters, empty-state recovery and responsive layouts`);
  }
} finally {
  socket?.close(); browser.kill();
  if (server.listening) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  if (path.dirname(path.resolve(profile)) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith('bloodlink-map-browser-')) {
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
}
