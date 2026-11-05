import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { loadPure } from './helpers/loadPure.mjs';
const { CLIENT_CONTRACT, compatibilityFetch, clientCompatibilityOptions } = await loadPure('src/lib/clientCompatibility.js');

test('426 reaches the caller unchanged and requests refresh without a retry', async () => {
  let calls = 0, notices = 0;
  const response = new Response(JSON.stringify({code:'PT426'}), {status:426});
  const fetch = compatibilityFetch(async () => { calls++; return response; }, () => notices++);
  assert.equal(await fetch('https://synthetic.invalid'), response);
  assert.deepEqual(await response.json(), {code:'PT426'});
  assert.equal(calls, 1);
  assert.equal(notices, 1);
});

for (const status of [200, 401, 403, 409, 500]) {
  test(`${status} is not reclassified as a client update`, async () => {
    let notices = 0;
    const fetch = compatibilityFetch(async () => new Response('{}', {status}), () => notices++);
    assert.equal((await fetch('https://synthetic.invalid')).status, status);
    assert.equal(notices, 0);
  });
}

test('network failure remains a failure, never an update or successful save', async () => {
  const original = new TypeError('synthetic offline');
  const fetch = compatibilityFetch(async () => { throw original; }, () => assert.fail('unexpected update'));
  await assert.rejects(fetch('https://synthetic.invalid'), error => error === original);
});

test('actual Supabase SDK forwards the current contract on shared RPC and direct DML', async () => {
  const requests = [];
  const client = createClient('https://synthetic.invalid', 'synthetic-publishable-key', {
    accessToken: async () => 'synthetic-access-token',
    global: clientCompatibilityOptions(async (input, init) => {
      requests.push({url:String(input), method:init.method, headers:new Headers(init.headers)});
      return new Response('[]', {status:200, headers:{'Content-Type':'application/json'}});
    }, () => assert.fail('unexpected refresh')),
  });
  assert.equal((await client.rpc('submit_member_attendance', {target_attendance_type:'attending'})).error, null);
  assert.equal((await client.from('saturday_meetings').update({court_count:2}).eq('id','synthetic')).error, null);
  assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.equal(request.headers.get('x-client-info'), CLIENT_CONTRACT);
    assert.equal(request.headers.get('authorization'), 'Bearer synthetic-access-token');
  }
  assert.deepEqual(requests.map(r => r.method), ['POST','PATCH']);
});
