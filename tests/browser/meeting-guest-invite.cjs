const {chromium}=require('playwright');const assert=require('node:assert/strict');const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.clock.setFixedTime(new Date('2026-11-10T14:00:00Z'));
 const url='http://127.0.0.1:4194/tests/ui/meeting-guest-invite.html';
 fs.mkdirSync('docs/qa/meeting-guest-invites',{recursive:true});
 await page.goto(url);await page.getByRole('button',{name:'카카오로 로그인하고 신청'}).click();
 for(const width of [360,390,430,768,1280,1440]){await page.setViewportSize({width,height:900});await page.getByRole('textbox',{name:'실명',exact:true}).waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:`docs/qa/meeting-guest-invites/guest-form-${width}.png`,fullPage:true});}
 await page.getByRole('textbox',{name:'실명',exact:true}).fill('가상 게스트');await page.getByRole('combobox',{name:'성별',exact:true}).selectOption('female');await page.getByRole('combobox',{name:'급수',exact:true}).selectOption('D');await page.getByRole('combobox',{name:'연령대',exact:true}).selectOption('30대');await page.getByRole('button',{name:'이 정모에 게스트 신청',exact:true}).click();await page.getByRole('region',{name:'내 게스트 신청'}).waitFor();
 await page.getByRole('button',{name:'신청 취소',exact:true}).click();await page.getByRole('heading',{name:'가상 게스트 · 취소',exact:true}).waitFor();
 await page.getByRole('button',{name:'코트 배정 시뮬레이션'}).click();await page.getByText('1코트 · 경기 중',{exact:true}).waitFor();await page.getByText('vs',{exact:true}).waitFor();await page.setViewportSize({width:390,height:844});await page.screenshot({path:'docs/qa/meeting-guest-invites/guest-court-390.png',fullPage:true});
 await page.getByRole('button',{name:'만료 시뮬레이션'}).click();await page.getByRole('alert').waitFor();assert.equal(await page.getByRole('region',{name:'내 게스트 신청'}).count(),0);
 await page.reload();await page.getByRole('button',{name:'카카오로 로그인하고 신청'}).click();await page.getByRole('button',{name:'기존 회원 전환'}).click();await page.getByRole('link',{name:'기존 앱 열기'}).waitFor();assert.equal(await page.getByRole('textbox',{name:'실명',exact:true}).count(),0);
 await page.goto(url+'?operator');await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'초대 링크 발급'}).click();await page.getByRole('textbox',{name:'발급된 게스트 초대 링크'}).waitFor();await page.screenshot({path:'docs/qa/meeting-guest-invites/operator-390.png',fullPage:true});
 await page.getByRole('button',{name:'철회',exact:true}).click();await page.getByText('초대 1 · 철회',{exact:true}).waitFor();assert.equal(await page.getByRole('textbox',{name:'발급된 게스트 초대 링크'}).count(),0);
 await page.getByRole('button',{name:'재발급',exact:true}).click();await page.getByText('초대 2 · 미사용',{exact:true}).waitFor();assert.deepEqual(errors,[]);
 console.log('PASS: six responsive widths, signed-out invitation, OAuth-return handoff, apply/cancel, expiry clears private state, member route preservation, operator issue/revoke/reissue');await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
