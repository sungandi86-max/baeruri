const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await page.clock.setFixedTime(new Date('2026-11-10T14:00:00Z'));
 await page.goto('http://127.0.0.1:4195/tests/ui/meeting-guest-invite.html');
 await page.getByRole('button',{name:'카카오로 로그인하고 신청'}).click();
 await page.getByRole('button',{name:'코트 배정 시뮬레이션'}).click();
 await page.getByText('1코트 · 경기 중',{exact:true}).waitFor();
 for(const width of [390,1280]){
  await page.setViewportSize({width,height:844});
  const body=await page.locator('body').innerText();
  assert(body.includes('게스트 참가자'));assert(body.includes('가상 게스트 D'));assert(!body.includes('null'));assert(!body.includes('undefined'));assert(body.includes('vs'));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:`docs/qa/meeting-guest-invites/privacy-court-${width}.png`,fullPage:true});
 }
 assert.deepEqual(errors,[]);console.log('PASS: masked court slot keeps team layout without null/undefined or horizontal overflow at 390/1280');await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
