import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {createClient} from '@supabase/supabase-js';
const conflict={code:'PT409',message:'COURT_MATCH_STALE_VERSION'};
let calls=[];
globalThis.__courtMock={rpc:async(name,args)=>{calls.push({name,args});return {data:null,error:conflict};}};
const source=(await readFile(new URL('../../src/services/courtMatches.js',import.meta.url),'utf8')).replace('import { supabase } from "../lib/supabase";','const supabase=globalThis.__courtMock;');
const api=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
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
test('new and legacy conflict contract keep safe operator guidance and refresh handling',async()=>{
 assert.equal(api.getCourtMatchMutationErrorMessage(conflict),api.getCourtMatchMutationErrorMessage({code:'40001'}));
 assert.ok(!api.getCourtMatchMutationErrorMessage(conflict).includes(conflict.message));
 const hook=await readFile(new URL('../../src/hooks/useCourtMatches.js',import.meta.url),'utf8');
 assert.match(hook,/\["40001", "PT409", "23505", "23514", "55000", "P0002"\]\.includes\(error\?\.code\)\) await refresh\(\)/);
});
