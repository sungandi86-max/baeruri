import React, {useEffect,useState} from 'react';
import {meetingGuestInvites} from '../../../services/meetingGuestInvites';
export function MeetingGuestInviteManager({meetingId,api=meetingGuestInvites}) {
  const [rows,setRows]=useState([]); const [issued,setIssued]=useState(null);
  const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
  const [revision,setRevision]=useState(0);
  useEffect(()=>{let active=true;setRows([]);setMessage('');
    if(meetingId)api.list(meetingId).then(data=>{if(active)setRows(data);}).catch(()=>{if(active)setMessage('초대 목록을 확인하지 못했어요.');});
    return ()=>{active=false;};
  },[meetingId,api,revision]);
  useEffect(()=>{setIssued(null);},[meetingId]);
  async function run(operation){setBusy(true);setMessage('');try{const result=await operation();setRevision(x=>x+1);return result;}catch{setMessage('초대를 변경하지 못했어요. 권한과 정모 상태를 확인해주세요.');}finally{setBusy(false);}}
  async function issue(replaceId=null){const result=await run(()=>api.create(meetingId,replaceId));if(result)setIssued(result);}
  const button='min-h-12 rounded-xl border border-baeruri-border px-3 text-sm font-semibold disabled:opacity-50';
  return <section aria-label="정모 한정 게스트 초대" className="space-y-3 rounded-2xl border border-baeruri-border bg-white p-4"><h2 className="font-semibold">정모 한정 게스트 초대</h2><p className="text-sm leading-6 text-baeruri-secondary">링크 하나는 카카오 계정 한 명만 사용할 수 있습니다. 정모 종료 시 만료되며, 기존 게스트 선정·입금·출석 절차를 따릅니다.</p>
    <button className={button} disabled={busy||!meetingId} onClick={()=>issue()}>초대 링크 발급</button>
    {issued?<div className="space-y-2 rounded-xl bg-baeruri-pink-soft p-3"><p className="text-sm">링크는 이 화면에서만 다시 확인할 수 있어요. 다른 사람에게 재공유하지 마세요.</p><input aria-label="발급된 게스트 초대 링크" readOnly className="min-h-12 w-full rounded-xl border border-baeruri-border bg-white px-3 text-sm" value={`${window.location.origin}/guest/invite/${issued.token}`}/><button className={button} onClick={async()=>{try{await navigator.clipboard.writeText(`${window.location.origin}/guest/invite/${issued.token}`);setMessage('초대 링크를 복사했어요.');}catch{setMessage('위 링크를 직접 복사해주세요.');}}}>링크 복사</button></div>:null}
    {message?<p role="status" className="text-sm leading-6">{message}</p>:null}
    <ul className="space-y-2">{rows.map((row,index)=><li key={row.id} className="rounded-xl border border-baeruri-border p-3"><p className="text-sm">초대 {rows.length-index} · {row.revoked?'철회':Date.parse(row.expires_at)<=Date.now()?'만료':row.claimed?'사용됨':'미사용'}</p><p className="mt-1 text-xs text-baeruri-secondary">만료 {new Date(row.expires_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})}</p><div className="mt-2 flex flex-wrap gap-2"><button className={button} disabled={busy||row.revoked} onClick={async()=>{await run(()=>api.revoke(row.id));if(issued?.id===row.id)setIssued(null);}}>철회</button><button className={button} disabled={busy} onClick={()=>issue(row.id)}>재발급</button></div></li>)}</ul>
  </section>;
}
