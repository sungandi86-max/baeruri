import assert from 'node:assert/strict';
import fs from 'node:fs';
const fixture={syntheticOnly:true,members:Array.from({length:20},(_,i)=>({alias:`QA-${String(i+1).padStart(2,'0')}`,memberType:i>=18?'guest':'regular'}))};
assert.equal(fixture.syntheticOnly,true);assert.equal(fixture.members.length,20);
export function rng(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
export function harness(engine,config) {
 const random=rng(config.seed),base=Date.parse('2026-11-07T09:00:00+09:00');
 const rows=fixture.members.map((r,i)=>({id:r.memberType==='guest'?`guest-${r.alias}`:r.alias,
  name:r.alias,nick:r.alias,gender:i%2?'여':'남',level:config.profile==='uniform'?'C':['S','A','B','C','D'][i%5],status:'활동'}));
 const guests=Object.fromEntries(rows.filter(r=>r.id.startsWith('guest-')).map(r=>[r.id,r]));
 const ids=rows.slice(0,config.count).map(r=>r.id);
 const order=[...ids];for(let i=order.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
 const initial=config.variant==='late-join'?order.slice(0,-4):order;
 const state={now:base,queue:[...initial],courts:[],courtCount:config.courts,joined:{},recentPairs:[],
  gameResults:[],partnerRequests:[],paused:[],votes:{'QA-EVENT':{}},attendance:{},toasts:[]};
 const eligible=new Set(initial);for(const id of initial){state.joined[id]=base;state.votes['QA-EVENT'][id]='참석';}
 const update=key=>value=>{state[key]=typeof value==='function'?value(state[key]):value;};
 const visible=()=>engine.model.selectActiveCourts?engine.model.selectActiveCourts(state.courts,state.courtCount):state.courts.filter(c=>c.name!=='직코').slice(0,state.courtCount);
 const playing=()=>state.courts.filter(c=>c.status==='경기중').flatMap(c=>[...c.a,...c.b]);
 function courtCount(n){if(engine.model.canReduceCourtCount&&!engine.model.canReduceCourtCount(state.courts,n))return false;state.courtCount=n;while(state.courts.length<n)state.courts.push({name:`${state.courts.length+1}코트`,status:'대기',a:[],b:[]});}
 courtCount(config.courts);
 const forbidden=new Proxy({},{get(){throw Error('NETWORK_ADAPTER_FORBIDDEN');}});
 const joined=players=>{for(const id of players)state.joined[id]??=state.now;};
 const clear=players=>{for(const id of players)delete state.joined[id];};
 function recommend(){engine.tick(state.now);return engine.makeNext({activeQueue:state.queue.filter(id=>!state.paused.includes(id)),
  activeCourts:visible(),recentPairs:state.recentPairs,gameResults:state.gameResults,
  partnerRequests:state.partnerRequests,selectedEventId:'QA-EVENT',members:rows,
  guestDetails:Object.fromEntries(rows.filter(r=>r.id.startsWith('guest-')).map(r=>[r.id,r])),
  queueJoinedAt:state.joined,nowTick:state.now,matchType:config.matchType||'성별무관',supportBeginner:false,levelScores:engine.levels});}
 const live=()=>({attendance:state.attendance,votes:state.votes,queue:state.queue,members:rows,guestDetails:guests,activeCourts:visible(),activeQueue:state.queue.filter(id=>!state.paused.includes(id)),safeCourts:state.courts,currentCourtPlayers:playing(),canManage:true,selectedEvent:{id:'QA-EVENT'},isParticipantEligible:id=>engine.safety?engine.safety.isAttendingPlayer(id,{members:rows,guestDetails:guests,eventId:'QA-EVENT',votes:state.votes,attendance:state.attendance,queue:[...state.queue,...playing()]}):eligible.has(id)&&state.votes['QA-EVENT'][id]!=='불참'&&!['취소','노쇼'].includes(state.attendance[`QA-EVENT-${id}`])});
 function game(next=recommend(),options={}){engine.tick(state.now);return engine.game({
  ...live(),members:rows,guestDetails:guests,getCurrentState:live,activeCourts:visible(),activeQueue:state.queue.filter(id=>!state.paused.includes(id)),safeCourts:state.courts,
  currentCourtPlayers:visible().flatMap(c=>[...c.a,...c.b]),canManage:true,queueWritable:true,
  selectedEvent:{id:'QA-EVENT',title:'Synthetic QA'},matchType:config.matchType||'성별무관',next,
  supabaseMode:false,supabaseCourt:forbidden,supabaseQueue:forbidden,setCourts:update('courts'),setQueue:update('queue'),
  setRecentPairs:update('recentPairs'),setGameResults:update('gameResults'),setPartnerRequests:update('partnerRequests'),
  manualPlayers:[],setManualPlayers(){},displayName:id=>id,resolveMemberId:id=>id,
  clearQueueJoined:clear,markQueueJoined:joined,showToast:message=>state.toasts.push(message),...options});}
 function queue(options={}){engine.tick(state.now);return engine.queue({activeCourts:visible(),safeCourts:state.courts,getCurrentState:live,attendance:state.attendance,
  displayName:id=>id,guestDetails:{},legacyPaused:state.paused,manualName:'',members:rows,paused:state.paused,
  queue:state.queue,resolveMemberId:id=>id,selectedEvent:{id:'QA-EVENT'},setCourts:update('courts'),
  setLegacyPaused:update('paused'),setManualName(){},setQueue:update('queue'),showToast:message=>state.toasts.push(message),
  supabaseMode:false,supabaseQueue:forbidden,votes:state.votes,markQueueJoined:joined,clearQueueJoined:clear,...options});}
 function faults(){
  const all=playing(),active=visible().filter(c=>c.status==='경기중');const errors=[];
  if(new Set(all).size!==all.length)errors.push('DUPLICATE_ACTIVE_PLAYER');
  if(new Set(state.queue).size!==state.queue.length)errors.push('DUPLICATE_QUEUE');
  if(state.queue.some(id=>all.includes(id)))errors.push('PLAYING_AND_QUEUED');
  if(all.some(id=>!eligible.has(id))||state.queue.some(id=>!eligible.has(id)))errors.push('INELIGIBLE_PLAYER');
  if([...eligible].some(id=>!all.includes(id)&&!state.queue.includes(id)))errors.push('MISSING_ATTENDEE');
  if(state.courts.some(c=>c.status==='경기중'&&(c.a.length!==2||c.b.length!==2)))errors.push('INCOMPLETE_DOUBLES');
  if(state.courts.some(c=>c.status==='경기중'&&!visible().includes(c)))errors.push('HIDDEN_PLAYING_COURT');
  if(new Set(active.map(c=>c.name)).size!==active.length)errors.push('COURT_COLLISION');return errors;
 }
 return {ids,rows,eligible,state,base,random,visible,playing,courtCount,recommend,game,queue,faults,
  async remove(id){const result=await queue().removeQueue(id);if(result?.ok===false)return result;eligible.delete(id);state.votes['QA-EVENT'][id]='불참';state.attendance[`QA-EVENT-${id}`]='취소';return result;},
  async join(id){state.votes['QA-EVENT'][id]='참석';delete state.attendance[`QA-EVENT-${id}`];await queue({manualName:id}).addQueue();eligible.add(id);},
  view:()=>JSON.parse(JSON.stringify({queue:state.queue,courts:state.courts,eligible:[...eligible]}))};
}
