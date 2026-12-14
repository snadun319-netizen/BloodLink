// First run npm run export:ui. This gallery never imports donor services or routing.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';

const root = path.resolve('.qa-private/ui-export');
const output = path.resolve('.qa-private/ui-review');
const profile = path.join(output, 'chrome-' + crypto.randomUUID());
const port = Number(process.env.UI_PREVIEW_PORT || 18083);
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
  let id=0;const pending=new Map(),errors=[],external=[];
  function send(method,params={}){return new Promise((resolve,reject)=>{const current=++id;const timer=setTimeout(()=>reject(new Error('Timed out: '+method)),15000);pending.set(current,{resolve,reject,timer});socket.send(JSON.stringify({id:current,method,params}));});}
  socket.onmessage=({data})=>{const message=JSON.parse(data);
    if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.text);
    if(message.method==='Network.requestWillBeSent' && /^https?:/.test(message.params.request.url) && new URL(message.params.request.url).hostname!=='127.0.0.1')external.push(message.params.request.url);
    if(message.id && pending.has(message.id)){const work=pending.get(message.id);pending.delete(message.id);clearTimeout(work.timer);message.error?work.reject(new Error(message.error.message)):work.resolve(message.result);}
  };
  async function evaluate(expression){const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);return result.result.value;}
  async function wait(expression){for(let i=0;i<150;i++){if(await evaluate(`Boolean(${expression})`))return;await delay(100);}throw new Error('Timed out: '+expression);}
  async function click(label){await evaluate(`(()=>{const n=[...document.querySelectorAll('[role="button"],button')].find(n=>n.getAttribute('aria-label')===${JSON.stringify(label)} || n.textContent.trim()===${JSON.stringify(label)});if(!n)throw Error('Missing button: '+${JSON.stringify(label)});n.click();})()`);await delay(100);}
  async function fill(label,value){await evaluate(`(()=>{const n=document.querySelector('[aria-label="${label}"]');const proto=n.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(n,${JSON.stringify(value)});n.dispatchEvent(new Event('input',{bubbles:true}));})()`);}
  async function shot(name){await delay(150);const result=await send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(output,name+'.png'),Buffer.from(result.data,'base64'));}
  await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
  await send('Page.bringToFront');await send('Emulation.setFocusEmulationEnabled',{enabled:true});
  await send('Page.navigate',{url:`http://127.0.0.1:${port}`});
  await wait('document.body.innerText.includes("BloodLink UI foundations")');
  for(const width of [320,390,768]){
    await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'Gallery fits '+width);
    await shot('ui-'+width);
  }
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:1000,deviceScaleFactor:1,mobile:false});
  for(const label of ['Primary action','Secondary action','Outlined action','Text action','Destructive action'])await click(label);
  assert.ok(await evaluate('document.body.innerText.includes("destructive pressed")'));
  await click('Disabled action');await click('Saving changes');assert.equal(await evaluate('document.body.innerText.includes("Unexpected")'),false);
  await click('Focus donor name');await wait('document.activeElement?.getAttribute("aria-label")==="Donor name"');
  await delay(100);
  assert.equal(await evaluate('getComputedStyle(document.activeElement.parentElement).outlineStyle'),'solid','Focused field has a visible outline');
  assert.equal(await evaluate('getComputedStyle(document.activeElement.parentElement).outlineWidth'),'2px');
  await fill('Donor name','Preview name');
  await shot('ui-field-focus');
  assert.equal(await evaluate(`document.querySelector('[aria-label="Email with error"]').getAttribute('aria-invalid')`),'true');
  assert.equal(await evaluate(`document.querySelector('[aria-label="Read-only field"]').readOnly`),true);
  assert.equal(await evaluate(`document.querySelector('[aria-label="Loading field"]').readOnly`),true);
  await fill('Account password','PreviewPassword!');
  assert.equal(await evaluate(`document.querySelector('[aria-label="Account password"]').type`),'password');
  await click('Show account password');assert.equal(await evaluate(`document.querySelector('[aria-label="Account password"]').type`),'text');
  await click('Hide account password');assert.equal(await evaluate(`document.querySelector('[aria-label="Account password"]').type`),'password');
  await evaluate(`document.querySelector('[aria-label="Donor name"]').parentElement.parentElement.scrollIntoView({block:'start'})`);await shot('ui-inputs');
  await fill('Search institutions','Kandy');await wait('document.body.innerText.includes("Search: Kandy")');
  await click('Clear search institutions');await wait('document.body.innerText.includes("Search is empty")');
  assert.equal(await evaluate('document.activeElement?.getAttribute("aria-label")'),'Search institutions','Clear restores input focus');
  await evaluate(`document.querySelector('[aria-label="Search institutions"]').parentElement.parentElement.scrollIntoView({block:'start'})`);await shot('ui-search-feedback');
  await click('Try again');assert.ok(await evaluate('document.body.innerText.includes("Retry requested")'));
  await click('Open confirmation');await wait('document.body.innerText.includes("Clear this preview?")');
  await wait(`document.querySelector('[role="dialog"][aria-label="Clear this preview?"]')`);
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab'});
  assert.ok(await evaluate(`document.querySelector('[role="dialog"]').contains(document.activeElement)`),'Keyboard focus stays inside dialog');
  await shot('ui-dialog');
  await click('Confirm preview');await wait(`document.querySelector('[aria-label="Confirm preview"]').getAttribute('aria-busy')==='true'`);
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
  assert.ok(await evaluate('document.body.innerText.includes("Clear this preview?")'),'Busy dialog blocks Escape');
  await wait('document.body.innerText.includes("Preview failure. Please try again.")');await shot('ui-dialog-error');
  await send('Emulation.setDeviceMetricsOverride',{width:320,height:480,deviceScaleFactor:1,mobile:false});
  assert.ok(await evaluate(`(()=>{const rect=document.querySelector('[data-testid="preview-confirmation"]').getBoundingClientRect();return rect.top>=0&&rect.bottom<=innerHeight;})()`),'Dialog fits a short phone viewport');
  await shot('ui-dialog-small');
  await click('Cancel');await wait('!document.body.innerText.includes("Clear this preview?")');
  await click('Open confirmation');await wait('document.body.innerText.includes("Clear this preview?")');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
  await wait('!document.body.innerText.includes("Clear this preview?")');
  assert.deepEqual(errors,[],'No browser exceptions');assert.deepEqual(external,[],'No external services or donor APIs requested');
  console.log('PASS: real React Native Web button variants/states, input focus/ref/error/read-only, password visibility, search clearing/refocus, retry, confirmation busy/error/cancel/Escape and 320/390/768px layouts');
} finally {
  socket?.close();browser.kill();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  if(path.dirname(path.resolve(profile))===output && path.basename(profile).startsWith('chrome-'))await fs.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200}).catch(()=>{});
}
