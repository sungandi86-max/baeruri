import assert from 'node:assert/strict';
import {test} from 'node:test';
import {countPartnerGames,planPreferredPartners} from '../src/utils/preferredPartners.js';
const match=(id,status='finished',meeting_id='m',a=['a','b'],b=['c','d'])=>({id,meeting_id,status,player1_member_id:a[0],player2_member_id:a[1],player3_member_id:b[0],player4_member_id:b[1]});
const requests=[{requester_id:'a',partner_id:'b',meeting_id:'m'},{requester_id:'b',partner_id:'a',meeting_id:'m'},{requester_id:'c',partner_id:'d',meeting_id:'m'}];
const plan=(matches=[],queue=['a','b','c','d'],rows=requests)=>planPreferredPartners({requests:rows,matches,meetingId:'m',eligibleIds:['a','b','c','d'],activeQueue:queue});
test('same pair counts reversed teams, reserves and deduplicates match IDs',()=>{
 assert.equal(countPartnerGames([match('1'),match('1'),match('2','playing','m',['c','d'],['b','a']),match('3','waiting')],'m','a','b'),3);
});
test('cancelled and other meeting excluded',()=>assert.equal(countPartnerGames([match('1','cancelled'),match('2','finished','other')],'m','a','b'),0));
for(const n of [0,1,2])test(`priority available after ${n} games`,()=>assert.equal(plan(Array.from({length:n},(_,i)=>match(String(i)))).requests[0]?.a,'a'));
test('fourth preference blocked after three including history',()=>{
 const p=plan([match('1'),match('2'),match('3','playing')]);assert.ok(p.forbiddenPairs.some(x=>x.includes('a')&&x.includes('b')));assert.ok(!p.requests.some(x=>x.a==='a'));assert.ok(p.statuses.some(x=>x.reason==='max_reached'));
});
test('mutual request precedes unilateral and deduplicates pair',()=>{const p=plan();assert.equal(p.requests.length,2);assert.equal(p.requests[0].mutual,true);assert.equal(p.requests[1].mutual,false)});
test('partner outside waiting pool does not prevent remaining requests',()=>{const p=plan([],['a','c','d']);assert.ok(p.statuses.some(x=>x.reason==='not_waiting'));assert.equal(p.requests.length,1)});
test('invalid/self request ignored; ordinary draw receives no restrictions',()=>{assert.equal(plan([],['a','b','c','d'],[{requester_id:'a',partner_id:'a',meeting_id:'m'}]).requests.length,0);assert.deepEqual(plan([],['a','b','c','d'],[]).forbiddenPairs,[])});
test('conflicts deterministic independent of response order',()=>{const r=[...requests,{requester_id:'d',partner_id:'a',meeting_id:'m'}];assert.deepEqual(plan([],['a','b','c','d'],r),plan([],['a','b','c','d'],r.slice().reverse()))});

test('duplicate display names remain distinguishable by member ID',async()=>{const {preferredPartnerLabel}=await import('../src/utils/preferredPartners.js');assert.notEqual(preferredPartnerLabel({id:'member-1',name:'합성 동일명',level:'C'}),preferredPartnerLabel({id:'member-2',name:'합성 동일명',level:'C'}))});

test('duplicate names with colliding short ID suffix expand the visible discriminator',async()=>{const {preferredPartnerLabel}=await import('../src/utils/preferredPartners.js');const rows=[{id:'11111111-1111-4111-8111-aaaa12345678',name:'합성 동일명',level:'C'},{id:'22222222-2222-4222-8222-bbbb12345678',name:'합성 동일명',level:'C'}];assert.notEqual(preferredPartnerLabel(rows[0],rows),preferredPartnerLabel(rows[1],rows));assert.match(preferredPartnerLabel(rows[0],rows),/^#aaaa12345678/)});

test('cancelled attendance removes preference priority without blocking ordinary candidates',()=>{const p=planPreferredPartners({requests,matches:[],meetingId:'m',eligibleIds:['a','c','d'],activeQueue:['a','b','c','d']});assert.ok(p.statuses.some(x=>x.requester_id==='a'&&x.reason==='unavailable'));assert.ok(!p.requests.some(x=>x.a==='a'))});