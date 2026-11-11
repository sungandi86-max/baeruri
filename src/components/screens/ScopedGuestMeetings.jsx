import React, { useCallback, useEffect, useState } from 'react';
import { AuthStatusScreen } from '../auth/AuthStatusScreen';
import { MeetingChatRoom } from '../meeting-chat/MeetingChatRoom';
import { fetchMeetingChatAccess } from '../../services/meetingChat';
import { getScopedGuestMeeting, listScopedGuestMeetings, scopedGuestErrorMessage } from '../../services/scopedGuestMeetings';
import { isConfirmedScopedGuest, scopedGuestAccessRefreshDelay, scopedGuestChatView } from '../../utils/scopedGuestMeetingState';

const blocked = new Set(['rejected', 'revoked', 'cancelled', 'canceled']);
const waiting = new Set(['pending', 'waiting', 'requested', 'selected']);
const statusLabel = (status) => blocked.has(status) ? '참가 승인이 취소되었어요' : confirmed.has(status) ? '참석 확정' : '운영진 확인을 기다리고 있어요';
const meetingDate = (row) => [row.meeting_date, row.start_time?.slice(0, 5), row.place].filter(Boolean).join(' · ');

function Header({ onSignOut }) {
  return <header className="flex items-center justify-between gap-3"><div><p className="text-sm font-semibold text-baeruri-pink-strong">TEAM BAERURI</p><h1 className="font-baeruri-display mt-1 text-2xl">초대받은 정모</h1></div><button type="button" className="min-h-12 px-3 text-sm underline" onClick={onSignOut}>로그아웃</button></header>;
}

function GuestList({ auth }) {
  const [state, setState] = useState({ loading: true, rows: [], error: '' });
  const load = useCallback(() => {
    setState((value) => ({ ...value, loading: true, error: '' }));
    listScopedGuestMeetings().then((rows) => setState({ loading: false, rows, error: '' })).catch((error) => setState({ loading: false, rows: [], error: scopedGuestErrorMessage(error) }));
  }, []);
  useEffect(load, [load, auth.authUser?.id]);
  return <main className="mx-auto min-h-[100dvh] max-w-xl space-y-5 bg-baeruri-background px-4 py-6 text-baeruri-text"><Header onSignOut={auth.signOut}/>
    {state.loading ? <p role="status">참가 정모를 확인하고 있어요.</p> : null}
    {state.error ? <section role="alert" className="rounded-2xl bg-white p-4"><p className="text-sm">{state.error}</p><button type="button" className="mt-3 min-h-12 font-semibold text-baeruri-pink-strong" onClick={load}>다시 확인</button></section> : null}
    {!state.loading && !state.error && !state.rows.length ? <section className="rounded-2xl bg-white p-5"><h2 className="font-semibold">확인할 정모가 없어요</h2><p className="mt-2 text-sm leading-6 text-baeruri-secondary">공유 초대 링크에서 참가 확인 요청을 먼저 제출해주세요.</p></section> : null}
    <div className="space-y-3">{state.rows.map((row) => <a key={row.meeting_id} href={`/guest/meeting/${row.meeting_id}`} className="block min-h-12 rounded-2xl border border-baeruri-border bg-white p-4"><div className="flex items-start justify-between gap-3"><h2 className="font-semibold">{row.title}</h2><span className="shrink-0 rounded-full bg-baeruri-pink-soft px-3 py-1 text-xs font-semibold text-baeruri-pink-strong">{statusLabel(row.status)}</span></div><p className="mt-2 text-sm text-baeruri-secondary">{meetingDate(row)}</p></a>)}</div>
  </main>;
}

function GuestDetail({ auth, meetingId }) {
  const [state, setState] = useState({ loading: true, row: null, access: null, error: '' });
  const load = useCallback(async () => {
    setState({ loading: true, row: null, access: null, error: '' });
    try {
      const row = await getScopedGuestMeeting(meetingId);
      const access = isConfirmedScopedGuest(row.status) ? await fetchMeetingChatAccess(meetingId) : null;
      setState({ loading: false, row, access, error: '' });
    } catch (error) { setState({ loading: false, row: null, access: null, error: scopedGuestErrorMessage(error) }); }
  }, [meetingId]);
  useEffect(load, [load, auth.authUser?.id]);
  const { row, access } = state;
  const view = scopedGuestChatView(row?.status, access);
  useEffect(() => {
    const delay = scopedGuestAccessRefreshDelay(access);
    if (delay === null) return undefined;
    const timer = window.setTimeout(load, delay);
    return () => window.clearTimeout(timer);
  }, [access?.can_read, access?.opens_at, access?.reason, auth.authUser?.id, meetingId, load]);
  return <main className="mx-auto min-h-[100dvh] max-w-xl space-y-4 bg-baeruri-background px-4 py-6 text-baeruri-text"><div className="flex items-center justify-between"><a href="/guest/meetings" className="inline-flex min-h-12 items-center font-semibold">정모 목록</a><button type="button" className="min-h-12 px-3 text-sm underline" onClick={auth.signOut}>로그아웃</button></div>
    {state.loading ? <p role="status">정모 참가 상태를 확인하고 있어요.</p> : null}
    {state.error ? <section role="alert" className="rounded-2xl bg-white p-4"><p className="text-sm">{state.error}</p><button type="button" className="mt-3 min-h-12 font-semibold text-baeruri-pink-strong" onClick={load}>다시 확인</button></section> : null}
    {row ? <section className="rounded-2xl border border-baeruri-border bg-white p-4"><h1 className="font-baeruri-display text-2xl">{row.title}</h1><p className="mt-2 text-sm text-baeruri-secondary">{meetingDate(row)}</p><p className="mt-3 text-sm font-semibold">{statusLabel(row.status)}</p></section> : null}
    {row && ['blocked', 'waiting'].includes(view) ? <section className="rounded-2xl bg-white p-4"><p className="text-sm leading-6">{blocked.has(row.status) ? '참가 승인이 없으므로 채팅방에 입장할 수 없어요.' : waiting.has(row.status) ? '운영진이 초대 대상을 확인하면 이 정모의 참가가 확정됩니다.' : '참가 상태를 운영진에게 확인해주세요.'}</p></section> : null}
    {row && ['preopen', 'unavailable'].includes(view) ? <section className="rounded-2xl bg-white p-4"><p className="text-sm leading-6">{view === 'preopen' ? '정모 시작 6시간 전부터 채팅방에 입장할 수 있어요' : '채팅 기록을 확인할 수 있는 시간이 지났거나 참가 자격이 변경되었어요.'}</p><button type="button" className="mt-3 min-h-12 font-semibold text-baeruri-pink-strong" onClick={load}>다시 확인</button></section> : null}
    {row && view === 'chat' ? <MeetingChatRoom meetingId={meetingId} authUserId={auth.authUser.id} title={`${row.title} 채팅`}/> : null}
  </main>;
}

export function ScopedGuestMeetings({ auth, route }) {
  if (auth.initialLoading) return <AuthStatusScreen mode="loading"/>;
  if (!auth.session) return <AuthStatusScreen mode="signedOut" configured={auth.configured} errorMessage={auth.errorMessage} onPrimary={() => auth.signInWithKakao({ returnPath: route.kind === 'detail' ? `/guest/meeting/${route.meetingId}` : '/guest/meetings' })}/>;
  if (auth.memberRow?.approval_status === 'approved') return <main className="mx-auto min-h-screen max-w-xl bg-baeruri-background p-6"><h1 className="text-2xl font-semibold">승인된 회원 계정입니다</h1><a href="/" className="mt-4 inline-flex min-h-12 items-center font-semibold text-baeruri-pink-strong">배루리 홈 열기</a></main>;
  return route.kind === 'detail' ? <GuestDetail key={`${auth.authUser.id}-${route.meetingId}`} auth={auth} meetingId={route.meetingId}/> : <GuestList key={auth.authUser.id} auth={auth}/>;
}
