import React, { useCallback, useEffect, useState } from 'react';
import { meetingGuestInvites, guestInviteError } from '../../services/meetingGuestInvites';
import { getGuestApplicationLabel } from '../../services/guestApplications';
const formatAgeLevel = (player) => `${String(player?.age_group || player?.guest_age_group || '').replace('대','')}${player?.level || ''}`;
const button = 'min-h-12 rounded-2xl bg-baeruri-pink px-4 py-3 text-sm font-semibold text-white disabled:opacity-50';
const field = 'mt-1 min-h-12 w-full rounded-xl border border-baeruri-border bg-white px-3 text-base';
export function GuestMeetingInvite({token,auth,api=meetingGuestInvites}) {
  const [meeting,setMeeting] = useState(null);
  const [status,setStatus] = useState(null);
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [revision,setRevision] = useState(0);
  const [profile,setProfile] = useState({name:'',gender:'',level:'',ageGroup:''});
  const refresh = useCallback(()=>setRevision(value=>value+1),[]);
  useEffect(()=>{
    let active=true;
    setLoading(true); setStatus(null); setMeeting(null); setError('');
    if (auth.initialLoading) return ()=>{active=false;};
    Promise.all([api.preview(token),auth.authUser ? api.status(token):null]).then(([nextMeeting,nextStatus])=>{
      if (active) {setMeeting(nextMeeting);setStatus(nextStatus);}
    }).catch(e=>{if(active)setError(guestInviteError(e));}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[token,auth.authUser?.id,auth.initialLoading,revision,api]);
  useEffect(()=>{
    const timer=setInterval(refresh,15000);
    const onVisible=()=>{if(document.visibilityState==='visible')refresh();};
    document.addEventListener('visibilitychange',onVisible);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',onVisible);};
  },[refresh]);
  useEffect(()=>{
    if(!meeting?.expires_at)return;
    const delay=Date.parse(meeting.expires_at)-Date.now();
    const timer=setTimeout(refresh,Math.max(0,Math.min(delay,2147483647)));
    return ()=>clearTimeout(timer);
  },[meeting?.expires_at,refresh]);
  const act=async operation=>{
    setSaving(true);setError('');
    try{await operation();refresh();}
    catch(e){setMeeting(null);setStatus(null);setError(guestInviteError(e));}
    finally{setSaving(false);}
  };
  const approved=auth.memberRow?.approval_status==='approved';
  return <main className="mx-auto min-h-screen max-w-xl space-y-5 bg-baeruri-background px-4 py-6 text-baeruri-text sm:p-8">
    <header><p className="text-sm font-semibold text-baeruri-pink">TEAM BAERURI</p><h1 className="mt-2 text-2xl font-bold">정모 게스트 초대</h1><p className="mt-2 text-sm leading-6 text-baeruri-secondary">이 초대는 정모 한 번에만 사용합니다. 앱 회원 가입은 필요하지 않아요.</p></header>
    {loading?<p role="status">초대와 신청 상태를 확인하고 있어요.</p>:null}
    {error?<div role="alert" className="rounded-2xl border border-baeruri-border bg-white p-4"><p className="break-keep text-sm leading-6">{error}</p><button type="button" onClick={refresh} className={`${button} mt-3`}>다시 확인</button></div>:null}
    {meeting?<section className="rounded-2xl border border-baeruri-border bg-white p-4"><h2 className="font-semibold">{meeting.title}</h2><p className="mt-2 text-sm">{meeting.date} · {meeting.start?.slice(0,5)}~{meeting.end?.slice(0,5)}</p><p className="mt-1 break-keep text-sm text-baeruri-secondary">{meeting.place}</p></section>:null}
    {!loading&&meeting&&!auth.authUser?<button type="button" className={`${button} w-full`} disabled={!auth.configured} onClick={()=>auth.signInWithKakao({returnPath:`/guest/invite/${token}`})}>카카오로 로그인하고 신청</button>:null}
    {auth.errorMessage?<p role="alert" className="text-sm">{auth.errorMessage}</p>:null}
    {meeting&&approved?<section className="rounded-2xl bg-white p-4"><p className="text-sm leading-6">이미 승인된 회원입니다. 기존 앱에서 정모 또는 게스트 모집을 신청해주세요.</p><a className={`${button} mt-3 inline-flex items-center`} href="/">기존 앱 열기</a></section>:null}
    {meeting&&auth.authUser&&!approved&&!loading&&!status?<form className="space-y-4 rounded-2xl border border-baeruri-border bg-white p-4" onSubmit={e=>{e.preventDefault();act(()=>api.submit(token,profile));}}>
      <h2 className="font-semibold">참가 확인 정보</h2>
      <label className="block text-sm">실명<input className={field} required minLength={2} maxLength={40} autoComplete="name" value={profile.name} onChange={e=>setProfile({...profile,name:e.target.value})}/></label>
      <label className="block text-sm">성별<select required className={field} value={profile.gender} onChange={e=>setProfile({...profile,gender:e.target.value})}><option value="" disabled>선택해주세요</option><option value="female">여성</option><option value="male">남성</option></select></label>
      <label className="block text-sm">급수<select required className={field} value={profile.level} onChange={e=>setProfile({...profile,level:e.target.value})}><option value="" disabled>선택해주세요</option>{['S','A','B','C','D','E'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="block text-sm">연령대<select required className={field} value={profile.ageGroup} onChange={e=>setProfile({...profile,ageGroup:e.target.value})}><option value="" disabled>선택해주세요</option>{['20대','30대','40대'].map(x=><option key={x}>{x}</option>)}</select></label>
      <p className="text-xs leading-5 text-baeruri-secondary">카카오 로그인 정보는 본인 확인에, 입력 정보는 이 정모의 참가 확인·출석·대진에 사용합니다. 운영진이 초대 대상을 확인하면 참가가 확정됩니다.</p>
      <button className={`${button} w-full`} disabled={saving}>{saving?'요청 중…':'참가 확인 요청'}</button>
    </form>:null}
    {status&&meeting?<section aria-label="내 게스트 신청" className="space-y-3 rounded-2xl border border-baeruri-border bg-white p-4"><h2 className="font-semibold">{status.name} · {getGuestApplicationLabel(status)}</h2><p className="text-sm">{status.age_group} · {status.level}급 · {status.checked_in?'현장 출석':'체크인 전'}</p>
      {['pending','waiting'].includes(status.status)?<button className={button} disabled={saving} onClick={()=>act(()=>api.cancel(token))}>신청 취소</button>:null}
      <h3 className="pt-2 font-semibold">내 코트·대진</h3>{status.matches?.length?status.matches.map((match,index)=><div key={index} className="rounded-xl bg-baeruri-background p-3"><p className="text-sm font-semibold">{match.court}코트 · {match.status==='playing'?'경기 중':'경기 대기'}</p><p className="mt-2 break-keep text-sm leading-6">{match.players.slice(0,2).map(p=>[p.name,formatAgeLevel(p)].filter(Boolean).join(' ')).join(' + ')}<span className="mx-2 font-semibold text-baeruri-pink">vs</span>{match.players.slice(2,4).map(p=>[p.name,formatAgeLevel(p)].filter(Boolean).join(' ')).join(' + ')}</p></div>):<p className="text-sm text-baeruri-secondary">참석 확정·현장 출석 후 배정된 경기만 표시됩니다.</p>}
      <a href="/guest/meetings" className={`${button} inline-flex w-full items-center justify-center`}>내 정모와 채팅 확인</a>
    </section>:null}
    {auth.authUser?<button type="button" className="min-h-12 px-4 text-sm underline" onClick={auth.signOut}>로그아웃</button>:null}
  </main>;
}
