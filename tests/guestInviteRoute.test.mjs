import test from 'node:test';
import assert from 'node:assert/strict';
import {guestInviteToken,guestInviteRedirect,scopedGuestRoute} from '../src/utils/guestInviteRoute.js';
const token='a'.repeat(64);
test('only a complete unguessable-token route survives OAuth return',()=>{
 assert.equal(guestInviteToken(`/guest/invite/${token}`),token);
 assert.equal(guestInviteRedirect('https://example.test',`/guest/invite/${token}`),`https://example.test/guest/invite/${token}`);
});
test('tokenless scoped guest routes survive OAuth return without accepting arbitrary paths',()=>{
 assert.deepEqual(scopedGuestRoute('/guest/meetings'),{kind:'list'});
 const id='11111111-1111-4111-8111-111111111111';
 assert.deepEqual(scopedGuestRoute(`/guest/meeting/${id}`),{kind:'detail',meetingId:id});
 assert.equal(guestInviteRedirect('https://example.test','/guest/meetings'),'https://example.test/guest/meetings');
 assert.equal(guestInviteRedirect('https://example.test',`/guest/meeting/${id}`),`https://example.test/guest/meeting/${id}`);
 for(const path of ['/guest/meeting/not-a-uuid','/guest/meetings?next=/','/guest/meeting/11111111-1111-4111-8111-111111111111#x']) assert.equal(scopedGuestRoute(path),null);
});
test('external, protocol-relative, query, fragment and encoded redirects fall back home',()=>{
 for(const path of ['https://evil.test/','//evil.test/',`/guest/invite/${token}?next=https://evil.test`,`/guest/invite/${token}#x`,'/%2f%2fevil.test','/guest/invite/short',undefined,{returnPath:'//evil.test'}])assert.equal(guestInviteRedirect('https://example.test',path),'https://example.test/');
});
