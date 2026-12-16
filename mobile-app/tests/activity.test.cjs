const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, api) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../src/' + file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText, { exports, require: name => { assert.equal(name, '../../services/api'); return { api, getApiUrl: url => new URL(url, 'http://backend.test/api/').toString() }; } });
  return exports;
}
test('empty database history stays empty and recorded donations are shown newest first', async () => {
  let records = [];
  const service = load('history/services/historyService.ts', { authGet: async endpoint => {
    assert.equal(endpoint, '/donors/me/donations'); return { data: { donorName: 'Current donor', summary: { totalDonations: records.length }, records } };
  } });
  assert.equal((await service.fetchDonationHistory()).records.length, 0);
  records = [{ id: '1', donatedAt: '2025-01-01' }, { id: '2', donatedAt: '2026-01-01' }];
  assert.equal((await service.fetchDonationHistory()).records[0].id, '2');
});
test('history failure propagates without substituting sample donations', async () => {
  const service = load('history/services/historyService.ts', { authGet: async () => { throw new Error('Please retry'); } });
  await assert.rejects(service.fetchDonationHistory(), /Please retry/);
});
test('record download resolves the backend relative ticket against the configured API', async () => {
  const service = load('history/services/historyService.ts', { authGet: async endpoint => {
    assert.equal(endpoint, '/donors/me/donation-record'); return { data: { url: '/api/donation-records/test-ticket' } };
  } });
  assert.equal(await service.fetchDonorRecordUrl(), 'http://backend.test/api/donation-records/test-ticket');
});
test('notifications load live inbox and persist read state through authenticated endpoints', async () => {
  const calls = [];
  const service = load('notifications/services/notificationsService.ts', {
    authGet: async endpoint => { calls.push(endpoint); return { data: [] }; },
    authPatch: async (endpoint, body) => { calls.push(endpoint); assert.equal(JSON.stringify(body), '{}'); }
  });
  assert.equal((await service.fetchNotifications()).length, 0);
  await service.markNotificationRead('8'); await service.markAllNotificationsRead();
  assert.deepEqual(calls, ['/notifications', '/notifications/8/read', '/notifications/read-all']);
});
test('availability changes persist consent through the existing donor endpoint', async () => {
  const service = load('profile/services/profileService.ts', { authPatch: async (endpoint, body) => {
    assert.equal(endpoint, '/donors/me/availability'); assert.equal(body.isAvailable, true);
    return { data: { fullName: 'Current donor', bloodGroup: 'B+', isAvailable: true } };
  } });
  assert.equal((await service.setMyAvailability(true)).isAvailable, true);
});

test('notification clearing uses authenticated writes with a clear-all cutoff and reports failures', async () => {
  const calls=[];
  const service=load('notifications/services/notificationsService.ts',{authPatch:async(endpoint,body)=>{calls.push([endpoint,JSON.stringify(body)]);}});
  await service.clearNotification('8');await service.clearAllNotifications(25);
  assert.deepEqual(calls,[['/notifications/8/clear','{}'],['/notifications/clear-all','{"throughId":25}']]);
  const failed=load('notifications/services/notificationsService.ts',{authPatch:async()=>{throw new Error('Please try again');}});
  await assert.rejects(failed.clearNotification('8'),/Please try again/);
});

test('inbox pages use authenticated ID cursors and health detail requires a separate read', async () => {
  const calls=[];
  const service=load('notifications/services/notificationsService.ts',{authGet:async endpoint=>{
    calls.push(endpoint);
    return {data:endpoint.includes('health-message')?{alert:{subject:'Private test'}}:[]};
  }});
  await service.fetchNotifications(undefined,25);
  await service.fetchNotifications(70,25);
  assert.deepEqual(calls,['/notifications?limit=25','/notifications?limit=25&before=70']);
  assert.equal((await service.fetchPrivateHealthMessage('42')).subject,'Private test');
  assert.equal(calls.at(-1),'/notifications/42/health-message');
});
