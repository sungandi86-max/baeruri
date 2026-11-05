import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {posix} from 'node:path';
const refs=[],pending=[];let refIndex=0;
const members=Array.from({length:20},(_,i)=>({id:`QA-${i+1}`,name:`QA-${i+1}`,gender:i%2?'여':'남',level:'C'}));
const props={members,events:[{id:'QA-EVENT',courtCount:2}],votes:{'QA-EVENT':Object.fromEntries(members.map(m=>[m.id,'참석']))},attendance:{},canManage:true};
const state={selectedEventId:'QA-EVENT',courts:[1,2,3].map(n=>({name:`${n}코트`,status:'대기',a:[],b:[]})),queueByEvent:{'QA-EVENT':members.map(m=>m.id)},legacyPaused:[],queueJoinedAt:{},recentPairs:[],gameResults:[],partnerRequests:[],guestDetails:{},nowTick:Date.now(),manualPlayers:[],manualName:''};
for(const key of Object.keys(state))state[`set${key[0].toUpperCase()+key.slice(1)}`]=v=>pending.push(()=>{state[key]=typeof v==='function'?v(state[key]):v;});
const context=vm.createContext({__ref:v=>{const i=refIndex++;return refs[i]??=( {current:v});},__state:state,__toast:()=>{},__remote:{matches:[],approvedMembers:[],memberMap:new Map()},__queue:{rows:[],source:'legacy'}},{codeGeneration:{strings:false,wasm:false}});
const stubs={react:'export const useRef=globalThis.__ref;export function useEffect(){}',
 'hooks/court/useCourtState.js':'export function useCourtState(){return globalThis.__state;}',
 'hooks/useToast.js':'export function useToast(){return globalThis.__toast;}',
 'hooks/useCourtMatches.js':'export function useCourtMatches(){return globalThis.__remote;}',
 'hooks/useCourtWaitQueue.js':'export function useCourtWaitQueue(){return globalThis.__queue;}',
 'services/courtWaitQueue.js':'export function resolveCanonicalQueueMemberId({identity}){return identity;}'};
const modules=new Map();
function module(path){if(!modules.has(path)){assert.ok(path==='react'||path.startsWith('hooks/')||path.startsWith('utils/')||path.startsWith('constants/')||path in stubs);const source=stubs[path]??fs.readFileSync(`src/${path}`,'utf8');modules.set(path,new vm.SourceTextModule(source,{context,identifier:path}));}return modules.get(path);}
const m=module('hooks/useCourt.js');await m.link((s,p)=>{if(s==='react')return module(s);assert.ok(s.startsWith('.'));let t=posix.normalize(posix.join(posix.dirname(p.identifier),s));if(!t.endsWith('.js'))t+='.js';return module(t);});await m.evaluate({timeout:2000});
function render(){while(pending.length)pending.shift()();refIndex=0;return m.namespace.useCourt(props);}
let hook=render();const held=hook;await held.startGame();await held.startGame();hook=render();assert.equal(hook.currentCourtPlayers.length,4);assert.equal(hook.queue.length,16);
await held.syncFromAttendance();hook=render();assert.equal(hook.queue.length,16);assert.equal(hook.currentCourtPlayers.length,4);assert.ok(!hook.queue.some(id=>hook.currentCourtPlayers.includes(id)));
const stale=hook;props.attendance[`QA-EVENT-${hook.next.a[0]}`]='취소';hook=render();const before=JSON.stringify(state.courts);await stale.startGame();render();assert.equal(JSON.stringify(state.courts),before);
props.events=[{id:'OTHER',courtCount:2}];render();await stale.endGame('1코트');render();assert.equal(JSON.stringify(state.courts),before);assert.equal(state.gameResults.length,0);
console.log(JSON.stringify({actualUseCourt:'PASS',batchBeforeRerender:'PASS',staleSync:'PASS',staleAttendance:'PASS',oldEventFinish:'PASS',remoteHooks:'mocked; NOT RUN',networkCalls:0}));
