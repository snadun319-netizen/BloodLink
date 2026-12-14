const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync(path.resolve(__dirname, '../src/requests/services/requestsService.ts'), 'utf8');
function service(client) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    { exports, require: name => { assert.equal(name, '../../services/api'); return { api: client }; } });
  return exports;
}
test('request feed returns the authenticated API response including an empty feed', async () => {
  const data = { donorInitials: 'QA', unreadAlertsCount: 0, activeCount: 0, alerts: [], activeMission: null };
  const client = service({ authGet: async route => { assert.equal(route, '/requests/me'); return { data }; } });
  assert.deepEqual(await client.fetchRequestsData(), data);
});
test('failed request reads propagate without substituting sample missions', async () => {
  const client = service({ authGet: async () => { throw new Error('Connection unavailable'); } });
  await assert.rejects(client.fetchRequestsData(), /Connection unavailable/);
});
test('request acceptance and coordinator messages use authenticated writes', async () => {
  const calls = [];
  const client = service({ authPost: async (route, body) => { calls.push({ route, body }); return { data: { success: true } }; } });
  await client.respondToAlertRequest('42', 'accepted');
  await client.notifyMissionCoordinator('42', 'Arriving soon');
  assert.equal(calls[0].route, '/requests/42/respond');
  assert.equal(calls[0].body.status, 'accepted');
  assert.equal(calls[1].route, '/requests/mission/42/notify');
  assert.equal(calls[1].body.reason, 'Arriving soon');
});
