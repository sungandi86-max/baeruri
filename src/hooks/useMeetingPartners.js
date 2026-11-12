import { useCallback, useEffect, useRef, useState } from 'react';
import * as partnerService from '../services/meetingPartners';

export function useMeetingPartners({ meetingId, enabled }, api = partnerService) {
  const [state, setState] = useState({ meetingId: null, requests: [], participants: [], revision: '', loading: false, error: '' });
  const [saving, setSaving] = useState(false);
  const sequence = useRef(0);
  const activeScope = useRef({ meetingId, enabled });
  useEffect(() => { activeScope.current = { meetingId, enabled }; setSaving(false); }, [meetingId, enabled]);
  const refresh = useCallback(async () => {
    if (!enabled || !meetingId || activeScope.current.meetingId !== meetingId || !activeScope.current.enabled) return null;
    const id = ++sequence.current;
    setState((old) => ({ ...old, loading: true, error: '' }));
    try {
      const context = await api.fetchMeetingPartnerContext(meetingId);
      if (id !== sequence.current) return null;
      setState({ ...context, meetingId, loading: false, error: '' });
      return context;
    } catch {
      if (id === sequence.current) setState({ meetingId, requests: [], participants: [], revision: '', loading: false, error: '희망 파트너 정보를 불러오지 못했습니다. 서버 연결을 확인해주세요.' });
      return null;
    }
  }, [enabled, meetingId, api]);
  useEffect(() => {
    refresh();
    if (!enabled || !meetingId) return () => { sequence.current++; };
    const stop = api.subscribeMeetingPartners(meetingId, refresh);
    window.addEventListener('focus', refresh);
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => { sequence.current++; stop(); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', visible); };
  }, [enabled, meetingId, refresh, api]);
  const save = async (partnerId, version) => {
    if (!enabled || !meetingId || saving) return { ok: false, message: '서버 연결을 확인해주세요.' };
    const scope = activeScope.current;
    setSaving(true);
    try {
      await api.saveMeetingPartnerRequest({ meetingId, partnerId, version });
      if (activeScope.current !== scope) return { ok: false, message: '정모 선택이 변경됐습니다.' };
      const latest = await refresh();
      return { ok: true, message: latest ? '희망 파트너 요청을 저장했습니다.' : '서버 저장은 완료됐습니다. 최신 목록을 다시 불러와주세요.' };
    } catch (error) {
      if (activeScope.current === scope) await refresh();
      return { ok: false, message: api.partnerErrorMessage(error) };
    } finally {
      if (activeScope.current === scope) setSaving(false);
    }
  };
  const scoped = state.meetingId === meetingId && enabled;
  return { requests: scoped ? state.requests : [], participants: scoped ? state.participants : [], revision: scoped ? state.revision : '',
    ready: Boolean(scoped && state.revision && !state.loading && !state.error), loading: enabled && (!scoped || state.loading), error: scoped ? state.error : '', saving, save, refresh };
}
