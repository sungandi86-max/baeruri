import fs from 'node:fs';
import crypto from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {posix,resolve} from 'node:path';
export async function load(root=resolve('src')) {
 const hashes={};const context=vm.createContext({__clock:Date.parse('2026-11-07T09:00:00+09:00')},{codeGeneration:{strings:false,wasm:false}});
 vm.runInContext('const NativeDate=Date;globalThis.Date=class extends NativeDate{constructor(...a){super(...(a.length?a:[__clock]));}static now(){return __clock;}toLocaleString(){return this.toISOString();}};',context);
 const allowed=new Set(['utils/drawEngine.js','utils/partnerRequests.js','utils/drawSafety.js','hooks/court/createGameActions.js','hooks/court/createQueueActions.js','hooks/court/courtModel.js','utils/identity.js','utils/baeruriFees.js','constants/referrals.js','constants/fees.js']);const modules=new Map();
 function module(path){assert.ok(allowed.has(path),'IMPORT_DENIED');if(!modules.has(path)){const bytes=fs.readFileSync(resolve(root,path));hashes[path]=crypto.createHash('sha256').update(bytes).digest('hex');modules.set(path,new vm.SourceTextModule(bytes.toString('utf8'),{context,identifier:path,importModuleDynamically(){throw Error('IMPORT_DENIED');}}));}return modules.get(path);}
 async function evaluate(path){const m=module(path);if(m.status==='unlinked')await m.link((s,p)=>{assert.ok(s.startsWith('.'));let t=posix.normalize(posix.join(posix.dirname(p.identifier),s));if(!t.endsWith('.js'))t+='.js';return module(t);});if(m.status!=='evaluated')await m.evaluate({timeout:2000});return m.namespace;}
 const safety=fs.existsSync(resolve(root,'utils/drawSafety.js'))?await evaluate('utils/drawSafety.js'):null;
 const draw=await evaluate('utils/drawEngine.js'),game=await evaluate('hooks/court/createGameActions.js'),queue=await evaluate('hooks/court/createQueueActions.js'),fees=await evaluate('constants/fees.js'),model=await evaluate('hooks/court/courtModel.js');
 assert.equal(vm.runInContext('typeof fetch+":"+typeof process+":"+typeof require',context),'undefined:undefined:undefined');
 return {makeNext:draw.makeNext,game:game.createGameActions,queue:queue.createQueueActions,levels:fees.LEVEL_SCORES,model,safety,hashes,tick:t=>{context.__clock=t;}};
}
