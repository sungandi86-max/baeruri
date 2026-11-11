import React, {useEffect,useState} from 'react';
import {meetingGuestInvites} from '../../../services/meetingGuestInvites';

export function MeetingGuestInviteManager({meetingId,api=meetingGuestInvites}) {
  const [rows,setRows]=useState([]);
  const [issued,setIssued]=useState(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;
    setRows([]);
    setIssued(null);
    setMessage('');
    if(meetingId)api.list(meetingId).then(data=>{
      if(active)setRows(Array.isArray(data)?data:[]);
    }).catch(()=>{
      if(active)setMessage('초대 목록을 확인하지 못했어요.');
    });
    return ()=>{active=false;};
  },[meetingId,api,revision]);
  async function run(operation){
    setBusy(true);setMessage('');
    try{
      const result=await operation();
      setRevision(x=>x+1);
      return result;
    }catch{
      setMessage('초대를 변경하지 못했어요. 권한과 정모 상태를 확인해주세요.');
      return null;
    }finally{setBusy(false);}
  }
  async function issue(replaceId=null){
    const result=await run(()=>api.create(meetingId,replaceId));
    if(result)setIssued(result);
  }
  const button='min-h-12 rounded-xl border border-baeruri-border px-3 text-sm font-semibold disabled:opacity-50';
  const active=rows.find(row=>!row.revoked&&Date.parse(row.expires_at)>Date.now());
  const token=issued?.token||active?.token;
  const url=token?`${window.location.origin}/guest/invite/${token}`:'';
  return <section aria-label="정모 한정 게스트 초대" className="space-y-3 rounded-2xl border border-baeruri-border bg-white p-4">
    <h2 className="font-semibold">정모 공유 게스트 초대</h2>
    <p className="text-sm leading-6 text-baeruri-secondary">정모마다 공유 링크 하나를 여러 게스트에게 보낼 수 있어요. 게스트는 각자 카카오 로그인 후 개별 신청합니다. 정모 종료 시 링크가 만료돼요.</p>
    {active&&url?<div className="space-y-2 rounded-xl bg-baeruri-pink-soft p-3">
      <p className="text-sm font-semibold">현재 정모 공유 링크</p>
      <p className="text-xs text-baeruri-secondary">운영진 모두 같은 링크를 복사할 수 있어요. 링크를 아는 사람은 초대 페이지에 접근할 수 있으니 필요한 사람에게만 공유해 주세요.</p>
      <input aria-label="정모 공유 게스트 링크" readOnly className="min-h-12 w-full rounded-xl border border-baeruri-border bg-white px-3 text-sm" value={url}/>
      <button className={button} disabled={busy} onClick={async()=>{try{await navigator.clipboard.writeText(url);setMessage('공유 링크를 복사했어요.');}catch{setMessage('위 링크를 직접 복사해주세요.');}}}>공유 링크 복사</button>
    </div>:null}
    {!active?<button className={button} disabled={busy||!meetingId} onClick={()=>issue()}>정모 공유 링크 발급</button>:null}
    {active&&!active.token&&!issued?.token?<p className="text-xs text-baeruri-secondary">기존 1인용 초대 링크입니다. 공유 링크로 전환하면 이전 링크는 철회됩니다.</p>:null}
    {active?<div className="flex flex-wrap gap-2">
      <button className={button} disabled={busy} onClick={()=>issue(active.id)}>{active.token?'공유 링크 재발급':'공유 링크로 전환'}</button>
      <button className={button} disabled={busy} onClick={async()=>{const result=await run(()=>api.revoke(active.id));if(result!==null)setIssued(null);}}>현재 링크 철회</button>
    </div>:null}
    {active?<p className="text-xs text-baeruri-secondary">이 링크로 신청한 게스트 {active.application_count??0}명 · 만료 {new Date(active.expires_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}</p>:null}
    {message?<p role="status" className="text-sm leading-6">{message}</p>:null}
  </section>;
}
