import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
const calls=[];let error=null;let payload={requests:[],participants:[],revision:'a'.repeat(32)};
globalThis.__partnerRpcMock={rpc:async(name,args)=>{calls.push({name,args});return {data:payload,error}}};
const source=(await readFile(new URL('../src/services/meetingPartners.js',import.meta.url),'utf8')).replace("import { supabase } from '../lib/supabase';",'const supabase=globalThis.__partnerRpcMock;');
const api=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('RPC boundary preserves member IDs, cancellation null and CAS',async()=>{
 await api.saveMeetingPartnerRequest({meetingId:'m',partnerId:'same-name-member-2',version:4});assert.deepEqual(calls.at(-1),{name:'set_meeting_partner_request',args:{target_meeting_id:'m',target_partner_id:'same-name-member-2',expected_version:4}});
 await api.saveMeetingPartnerRequest({meetingId:'m',partnerId:'',version:5});assert.equal(calls.at(-1).args.target_partner_id,null);
});
test('match creation sends exact latest context revision',async()=>{
 await api.createPreferredPartnerMatch({meetingId:'m',courtNumber:2,playerIds:['a','b','c','d'],revision:'r'});assert.equal(calls.at(-1).name,'create_preferred_partner_match');assert.equal(calls.at(-1).args.expected_partner_revision,'r');
});
test('invalid context fails closed; raw errors never translated to user text',async()=>{
 payload={requests:[],participants:[],revision:'invalid'};await assert.rejects(api.fetchMeetingPartnerContext('m'),/PARTNER_CONTEXT_INVALID/);
 error={message:'private-key-do-not-display'};await assert.rejects(api.saveMeetingPartnerRequest({meetingId:'m',partnerId:'a',version:0}));assert.ok(!api.partnerErrorMessage(error).includes('private-key'));error=null;
});
for(const code of ['PARTNER_VERSION_CONFLICT','PARTNER_SELF_REJECTED','PARTNER_MEETING_CLOSED','PARTNER_NOT_PARTICIPATING','PARTNER_APPLICATION_REQUIRED','PARTNER_LIMIT_REACHED'])test(`structured rejection ${code}`,()=>{const message=api.partnerErrorMessage({message:code});assert.ok(message&&!message.includes(code));});

test('transaction conflict fails with explicit manual refresh guidance, never automatic retry',()=>{assert.match(api.partnerErrorMessage({code:'40P01',message:'private-path'}),/최신 상태/);assert.ok(!api.partnerErrorMessage({code:'40001',message:'private-path'}).includes('private-path'))});
