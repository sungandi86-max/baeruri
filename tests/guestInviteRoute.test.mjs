import test from 'node:test';
import assert from 'node:assert/strict';
import {guestInviteToken,guestInviteRedirect} from '../src/utils/guestInviteRoute.js';
const token='a'.repeat(64);
test('only a complete unguessable-token route survives OAuth return',()=>{
 assert.equal(guestInviteToken(`/guest/invite/${token}`),token);
 assert.equal(guestInviteRedirect('https://example.test',`/guest/invite/${token}`),`https://example.test/guest/invite/${token}`);
});
test('external, protocol-relative, query, fragment and encoded redirects fall back home',()=>{
 for(const path of ['https://evil.test/','//evil.test/',`/guest/invite/${token}?next=https://evil.test`,`/guest/invite/${token}#x`,'/%2f%2fevil.test','/guest/invite/short',undefined,{returnPath:'//evil.test'}])assert.equal(guestInviteRedirect('https://example.test',path),'https://example.test/');
});
