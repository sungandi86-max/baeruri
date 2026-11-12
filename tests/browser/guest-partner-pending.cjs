const {chromium}=require('playwright');
const assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.goto('http://127.0.0.1:4194/tests/ui/guest-partner-pending.html');
 await page.getByRole('button',{name:'게스트 이름 입력'}).click();
 const guestName=page.getByRole('textbox',{name:'희망 게스트 이름'});
 await guestName.fill('김게스트');
 await page.getByRole('button',{name:'게스트 파트너 요청 저장'}).click();
 await page.getByText('연결 대기 · 김게스트').waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'390px member must not overflow');
 await page.getByRole('button',{name:'운영진',exact:true}).click();
 await page.getByText('요청회원 → 김게스트').waitFor();
 assert.equal(await page.getByRole('button',{name:'파트너 연결'}).isDisabled(),true,'unapproved guest cannot be linked');
 await page.getByRole('button',{name:'게스트 승인 대기'}).click();
 await page.getByRole('combobox',{name:'승인된 게스트 선택'}).selectOption('60000000-0000-4000-8000-000000000009');
 page.once('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'파트너 연결'}).click();
 await page.getByText('연결 완료', {exact:false}).last().waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'390px operator must not overflow');
 assert.deepEqual(errors,[]);
 console.log('GUEST_PARTNER_BROWSER_PASS: member name pending, operator unapproved gate, approved explicit ID link, 390px overflow, no page errors');
 await browser.close();
})().catch(error=>{console.error(error);process.exit(1)});
