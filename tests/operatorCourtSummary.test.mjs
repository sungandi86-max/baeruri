import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
const server = await createServer({server:{middlewareMode:true},appType:'custom'});
const {OperatorCourtSummary} = await server.ssrLoadModule('/src/components/screens/LiveCourt/OperatorCourtSummary.jsx');
const base = {selectedEvent:{id:'new'},supabaseMode:true,participation:{ready:true,error:'',rows:[{checked_in:true}]},courtLoading:false,courtErrorMessage:'',activeCourts:[{status:'경기중',a:['a','b'],b:['c','d']}],activeQueue:['e','f']};
function render(overrides={}){return renderToStaticMarkup(React.createElement(OperatorCourtSummary,{court:{...base,...overrides},votes:{old:{a:'참석',b:'참석'},new:{c:'참석'}},attendance:{}}));}
test('summary counts only selected meeting and current server state',()=>{const html=render();assert.match(html,/>1명</);assert.match(html,/>4명</);assert.match(html,/>2명</);});
test('loading hides counts until selected meeting participation is ready',()=>{for(const change of [{courtLoading:true},{participation:{...base.participation,ready:false}}]){const html=render(change);assert.equal((html.match(/>—</g)||[]).length,4);assert.doesNotMatch(html,/>\d명</);assert.match(html,/role="status"/);}});
test('court and participation errors hide all stale totals',()=>{for(const change of [{courtErrorMessage:'합성 경기 조회 오류'},{participation:{...base.participation,error:'합성 참석 조회 오류'}}]){const html=render(change);assert.match(html,/role="alert"/);assert.doesNotMatch(html,/>\d명</);}});
test.after(async()=>server.close());
