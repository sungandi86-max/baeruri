import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadPure} from './helpers/loadPure.mjs';
import {planPreferredPartners} from '../src/utils/preferredPartners.js';
const engine=await loadPure('src/utils/drawEngine.js');
const original=await loadPure('src/utils/drawEngine.js',true);
const ids=Array.from({length:20},(_,i)=>`synthetic-${String(i+1).padStart(2,'0')}`);
const members=ids.map((id,i)=>({id,name:`합성 ${i}`,level:['B','C','D'][i%3],gender:'여'}));
const input=(count=20,courts=2)=>({activeQueue:ids.slice(0,count),activeCourts:Array.from({length:courts},(_,i)=>({name:`${i+1}코트`,status:'대기'})),recentPairs:[],gameResults:[],partnerRequests:[],selectedEventId:'m',members,guestDetails:{},queueJoinedAt:{},nowTick:0,matchType:'여복',supportBeginner:false,levelScores:{B:4,C:3,D:2}});
for(const count of [8,12,16,20])for(const courts of [2,3])test(`no preference preserves exact original ${count}/${courts}`,()=>assert.deepEqual(engine.makeNext(input(count,courts)),original.makeNext(input(count,courts))));
const request={requester_id:ids[0],partner_id:ids[1],meeting_id:'m'};
const history=(n)=>Array.from({length:n},(_,i)=>({id:`match-${i}`,meeting_id:'m',status:i===2?'playing':'finished',player1_member_id:ids[0],player2_member_id:ids[1],player3_member_id:ids[2],player4_member_id:ids[3]}));
for(const n of [0,1,2,3])test(`real engine preference quota after ${n} existing games`,()=>{
 const p=planPreferredPartners({requests:[request],matches:history(n),meetingId:'m',eligibleIds:ids,activeQueue:ids});
 const next=engine.makeNext({...input(),partnerRequests:p.requests,forbiddenPartnerPairs:p.forbiddenPairs});
 const together=[next.a,next.b].some(team=>team.includes(ids[0])&&team.includes(ids[1]));assert.equal(together,n<3);
 assert.equal(new Set([...next.a,...next.b]).size,4);
});
test('mutual prioritized over unilateral in actual engine',()=>{
 const p=planPreferredPartners({requests:[request,{requester_id:ids[2],partner_id:ids[3],meeting_id:'m'},{requester_id:ids[3],partner_id:ids[2],meeting_id:'m'}],matches:[],meetingId:'m',eligibleIds:ids,activeQueue:ids});
 const next=engine.makeNext({...input(),partnerRequests:p.requests});assert.equal(next.requestedPair.mutual,true);assert.ok([next.a,next.b].some(team=>team.includes(ids[2])&&team.includes(ids[3])));
});
test('eligible preference outside fairness window does not hide next feasible request',()=>{
 const next=engine.makeNext({...input(),partnerRequests:[{type:'preferred',a:ids[18],b:ids[19]},{type:'preferred',a:ids[0],b:ids[1]}]});assert.equal(next.requestedPair.a,ids[0]);
});
test('fewer than four and impossible capped pairs return safely',()=>{
 assert.equal(engine.makeNext(input(3)),null);const all=ids.slice(0,4).flatMap((a,i)=>ids.slice(0,i).map(b=>[a,b]));assert.equal(engine.makeNext({...input(4),forbiddenPartnerPairs:all}),null);
});
for(const courts of [2,3])test(`20 members ${courts} courts no player/court duplication`,()=>{
 const config=input(20,courts);const playing=new Set(),usedCourts=new Set();
 for(let i=0;i<courts;i++){const next=engine.makeNext(config);assert.ok(!usedCourts.has(next.court));usedCourts.add(next.court);for(const id of [...next.a,...next.b]){assert.ok(!playing.has(id));playing.add(id)}config.activeQueue=config.activeQueue.filter(id=>!playing.has(id));config.activeCourts=config.activeCourts.map(c=>c.name===next.court?{...c,status:'경기중'}:c)}
 assert.equal(playing.size,courts*4);
});

for(const courts of [2,3])test(`30 completed rounds retain preference quota (${courts} courts)`,()=>{
 const queue=[...ids];const matches=[];const requests=ids.filter((_,i)=>i%2===0).map((id,i)=>({requester_id:id,partner_id:ids[i*2+1],meeting_id:'m'}));
 for(let round=0;round<30;round++){
   const config=input(20,courts);const busy=new Set();
   for(let court=0;court<courts;court++){
     const available=queue.filter(id=>!busy.has(id));const plan=planPreferredPartners({requests,matches,meetingId:'m',eligibleIds:ids,activeQueue:available});
     const next=engine.makeNext({...config,activeQueue:available,partnerRequests:plan.requests,forbiddenPartnerPairs:plan.forbiddenPairs});assert.ok(next);
     for(const id of [...next.a,...next.b]){assert.ok(!busy.has(id));busy.add(id)}
     matches.push({id:`${round}-${court}`,meeting_id:'m',status:'finished',player1_member_id:next.a[0],player2_member_id:next.a[1],player3_member_id:next.b[0],player4_member_id:next.b[1]});
     config.activeCourts=config.activeCourts.map(c=>c.name===next.court?{...c,status:'경기중'}:c);
   }
   const played=queue.filter(id=>busy.has(id));const waiting=queue.filter(id=>!busy.has(id));queue.splice(0,queue.length,...waiting,...played);
 }
 for(const row of requests){const count=matches.filter(m=>[[m.player1_member_id,m.player2_member_id],[m.player3_member_id,m.player4_member_id]].some(t=>t.includes(row.requester_id)&&t.includes(row.partner_id))).length;assert.ok(count<=3)}
});

test('waiting reservation and duplicate finished/playing rows consume one quota per match',()=>{
 const matches=[...history(2),{...history(1)[0],id:'reserved',status:'waiting'},{...history(1)[0],id:'match-0',status:'playing'}];
 const p=planPreferredPartners({requests:[request],matches,meetingId:'m',eligibleIds:ids,activeQueue:ids});const next=engine.makeNext({...input(),partnerRequests:p.requests,forbiddenPartnerPairs:p.forbiddenPairs});assert.ok(![next.a,next.b].some(t=>t.includes(ids[0])&&t.includes(ids[1])));
});
for(const matchType of ['혼복','성별무관'])test(`ordinary existing operator request + ${matchType} score unchanged`,()=>{const config={...input(),matchType,supportBeginner:true,partnerRequests:[{a:ids[0],b:ids[1],type:'tournament_practice',targetGames:3,completedGames:1}]};assert.deepEqual(engine.makeNext(config),original.makeNext(config))});
