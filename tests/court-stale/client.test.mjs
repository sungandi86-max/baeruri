import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {createClient} from '@supabase/supabase-js';
const conflict={code:'PT409',message:'COURT_MATCH_STALE_VERSION'};
let calls=[];
globalThis.__courtMock={rpc:async(name,args)=>{calls.push({name,args});return {data:null,error:conflict};}};
const source=(await readFile(new URL('../../src/services/courtMatches.js',import.meta.url),'utf8')).replace('import { supabase } from "../lib/supabase";','const supabase=globalThis.__courtMock;');
const api=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const hookSource=(await readFile(new URL('../../src/hooks/useCourtMatches.js',import.meta.url),'utf8'))
 .replace('import { createPreferredPartnerMatch, partnerErrorMessage } from "../services/meetingPartners";','const {createPreferredPartnerMatch,partnerErrorMessage}=globalThis.__hookDeps;')
 .replace('import { useCallback, useEffect, useMemo, useRef, useState } from "react";','const {useCallback,useEffect,useMemo,useRef,useState}=globalThis.__hookDeps;')
 .replace('import { resolveSupabaseMeeting } from "../services/guestApplications";','const {resolveSupabaseMeeting}=globalThis.__hookDeps;')
 .replace(/import \{[\s\S]*?\} from "\.\.\/services\/courtMatches";/,'const {cancelCourtMatch,createCourtMatch,fetchApprovedCourtMembers,fetchCourtMatches,finishCourtMatch,getCourtMatchMutationErrorMessage,removeCourtMatchesChannel,sortCourtMatches,startCourtMatch,subscribeToCourtMatches,updateCourtMatchPlayers}=globalThis.__hookDeps;');
let hookMutationError;
let refreshStarted;
let resolveRefresh;
let hookRenderId=0;
function renderCourtHook(error){
 hookMutationError=error;refreshStarted=0;
 const refreshGate=new Promise(resolve=>{resolveRefresh=resolve;});
 let stateIndex=0;let refIndex=0;
 const state=[{id:'meeting'}];const refs=[];
 globalThis.__hookDeps={
  useState:(initial)=>{const index=stateIndex++;if(!(index in state))state[index]=typeof initial==='function'?initial():initial;return [state[index],value=>{state[index]=typeof value==='function'?value(state[index]):value;}];},
  useRef:(initial)=>{const index=refIndex++;if(!refs[index])refs[index]={current:initial};return refs[index];},
  useCallback:value=>value,useEffect:()=>{},useMemo:factory=>factory(),
  resolveSupabaseMeeting:async()=>{refreshStarted++;await refreshGate;return {id:'meeting'};},
  fetchCourtMatches:async()=>[],fetchApprovedCourtMembers:async()=>[],
  createCourtMatch:async()=>{throw hookMutationError;},
  getCourtMatchMutationErrorMessage:errorValue=>`handled:${errorValue.code}`,
  sortCourtMatches:matches=>matches,
  createPreferredPartnerMatch:async()=>{},partnerErrorMessage:()=>'',cancelCourtMatch:async()=>{},finishCourtMatch:async()=>{},removeCourtMatchesChannel:()=>{},startCourtMatch:async()=>{},subscribeToCourtMatches:()=>null,updateCourtMatchPlayers:async()=>{},
 };
 stateIndex=0;refIndex=0;
 const isolatedSource=`${hookSource}\n// hook-render-${++hookRenderId}`;
 return import('data:text/javascript;base64,'+Buffer.from(isolatedSource).toString('base64')).then(module=>module.useCourtMatches({event:{id:'event'},enabled:true}));
}
test('SDK POST business conflict does not retry on HTTP409',async()=>{
 let requests=0;
 const client=createClient('https://synthetic.invalid','synthetic-public-key',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(url,options)=>{
  requests++;assert.equal(options.method,'POST');return new Response(JSON.stringify(conflict),{status:409,headers:{'Content-Type':'application/json'}});
 }}});
 const {error}=await client.rpc('mutate_court_match',{p_expected_version:0});
 assert.equal(error.code,'PT409');assert.equal(requests,1);
});
test('existing start/replace/finish/cancel each forward selected version once and propagate conflict',async()=>{
 const common={meetingId:'meeting',matchId:'match',expectedVersion:3};
 for(const [name,args] of [['startCourtMatch',common],['updateCourtMatchPlayers',{...common,playerIds:['a','b','c','d']}],['finishCourtMatch',{...common,resultCode:'team_a'}],['cancelCourtMatch',common]]){
  calls=[];await assert.rejects(api[name](args),error=>error===conflict);assert.equal(calls.length,1);assert.equal(calls[0].args.p_expected_version,3);
 }
});
test('new and legacy conflict contract keep safe operator guidance',async()=>{
 assert.equal(api.getCourtMatchMutationErrorMessage(conflict),api.getCourtMatchMutationErrorMessage({code:'40001'}));
 assert.ok(!api.getCourtMatchMutationErrorMessage(conflict).includes(conflict.message));
});
test('PT409 through useCourtMatches awaits exactly one fresh read',async()=>{
 const hook=await renderCourtHook(conflict);
 let settled=false;
 const mutation=hook.createAndStart({courtNumber:1,playerIds:['a','b','c','d']}).then(result=>{settled=true;return result;});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(refreshStarted,1);assert.equal(settled,false);
 resolveRefresh();
 assert.deepEqual(await mutation,{ok:false,message:'handled:PT409'});
 assert.equal(refreshStarted,1);
});
test('non-conflict mutation error through useCourtMatches does not trigger stale refresh',async()=>{
 const hook=await renderCourtHook({code:'PGRST999'});
 assert.deepEqual(await hook.createAndStart({courtNumber:1,playerIds:['a','b','c','d']}),{ok:false,message:'handled:PGRST999'});
 assert.equal(refreshStarted,0);
});
test('parallel court consumers register handlers before subscribing on independent channels',()=>{
 const channels=new Map();
 const removed=[];
 globalThis.__courtMock.channel=(name)=>{
  if(channels.has(name))return channels.get(name);
  const operations=[];
  const channel={
   on(){if(operations.includes('subscribe'))throw new Error('handler registered after subscribe');operations.push('on');return channel;},
   subscribe(){operations.push('subscribe');return channel;},
   operations,
  };
  channels.set(name,channel);
  return channel;
 };
 globalThis.__courtMock.removeChannel=async(channel)=>{removed.push(channel);};
 const first=api.subscribeToCourtMatches({meetingId:'meeting',onChange:()=>{},onStatus:()=>{}});
 const second=api.subscribeToCourtMatches({meetingId:'meeting',onChange:()=>{},onStatus:()=>{}});
 assert.notEqual(first,second);
 assert.equal(channels.size,2);
 for(const channel of channels.values())assert.deepEqual(channel.operations,['on','subscribe']);
 return Promise.all([api.removeCourtMatchesChannel(first),api.removeCourtMatchesChannel(second)]).then(()=>assert.deepEqual(removed,[first,second]));
});
