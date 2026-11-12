import { useCallback, useEffect, useRef, useState } from 'react';
import * as service from '../services/participation';
import { emitFieldOperationsRefresh } from '../utils/fieldOperationsRefresh';

export function useParticipation({ meetingId, enabled }, api = service) {
  const [data, setData] = useState({ meetingId: null, rows: [], error: '', loading: true });
  const [saving, setSaving] = useState(false);
  const [realtime, setRealtime] = useState('connecting');
  const scope = useRef(null);
  const sequence = useRef(0);
  const busy = useRef(false);
  const refresh = useCallback(async () => {
    if (!enabled || !meetingId || scope.current?.meetingId !== meetingId || !scope.current.enabled) return null;
    const request = ++sequence.current;
    try {
      const rows = await api.fetchParticipation(meetingId);
      if (request !== sequence.current) return null;
      setData({ meetingId, rows, error: '', loading: false });
      return rows;
    } catch {
      if (request === sequence.current) setData({ meetingId, rows: [], error: '참여 상태를 확인할 수 없습니다. 새 경기 추천을 중단했습니다.', loading: false });
      return null;
    }
  }, [meetingId, enabled, api]);
  useEffect(() => {
    scope.current = { meetingId, enabled };
    const current = scope.current;
    busy.current = false;
    setSaving(false);
    setData({ meetingId, rows: [], error: '', loading: true });
    setRealtime('connecting');
    refresh();
    if (!enabled || !meetingId) return () => { sequence.current++; scope.current = null; };
    const onChange = () => {
      emitFieldOperationsRefresh({ meetingId, source: "participation" });
      void refresh();
    };
    const stop = api.subscribeParticipation(meetingId, onChange, (status) => {
      if (scope.current !== current) return;
      setRealtime(status === 'SUBSCRIBED' ? 'connected' : 'error');
      if (status === 'SUBSCRIBED') refresh();
    });
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', visible);
    return () => { sequence.current++; scope.current = null; stop(); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', visible); };
  }, [meetingId, enabled, refresh, api]);
  const mutate = async (write, successMessage) => {
    if (!enabled || !meetingId || !scope.current || busy.current) return { ok: false, message: '저장 중이거나 연결되지 않았습니다.' };
    const current = scope.current;
    busy.current = true; setSaving(true);
    try {
      await write();
      if (scope.current !== current) return { ok: false, message: '정모 선택이 변경됐습니다.' };
      const rows = await refresh();
      return { ok: true, message: rows ? successMessage : '서버 저장은 완료됐습니다. 최신 상태를 다시 확인해주세요.' };
    } catch (error) {
      if (scope.current === current) await refresh();
      return { ok: false, message: api.participationError(error) };
    } finally {
      if (scope.current === current) { busy.current = false; setSaving(false); }
    }
  };
  const save = (state, version) => mutate(() => api.saveParticipation({ meetingId, state, version }), '서버에 상태를 저장했습니다. 종료 후 복귀 요청은 운영진 확인을 기다려주세요.');
  const approve = (memberId, version) => mutate(() => api.approveParticipationReturn({ meetingId, memberId, version }), '복귀를 승인했습니다. 대기열 마지막 순서로 참여합니다.');
  const scoped = enabled && data.meetingId === meetingId;
  return { rows: scoped ? data.rows : [], ready: Boolean(scoped && !data.loading && !data.error), error: scoped ? data.error : '', loading: Boolean(enabled && (!scoped || data.loading)), saving, realtime, save, approve, refresh };
}
