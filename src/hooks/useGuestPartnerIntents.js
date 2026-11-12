import { useCallback, useEffect, useRef, useState } from 'react';
import * as guestPartnerService from '../services/guestPartnerIntents';

export function useGuestPartnerIntents({ meetingId, enabled }, api = guestPartnerService) {
  const [state, setState] = useState({ meetingId: null, rows: [], error: '', loading: false });
  const [saving, setSaving] = useState(false);
  const sequence = useRef(0);
  const scope = useRef({ meetingId, enabled });
  useEffect(() => { scope.current = { meetingId, enabled }; }, [meetingId, enabled]);

  const refresh = useCallback(async () => {
    if (!meetingId || !enabled) return null;
    const next = ++sequence.current;
    setState((old) => ({ ...old, loading: true, error: '' }));
    try {
      const rows = await api.fetchGuestPartnerIntents(meetingId);
      if (next !== sequence.current) return null;
      setState({ meetingId, rows, error: '', loading: false });
      return rows;
    } catch {
      if (next === sequence.current) setState({ meetingId, rows: [], error: '게스트 파트너 요청을 확인하지 못했습니다.', loading: false });
      return null;
    }
  }, [meetingId, enabled, api]);

  useEffect(() => {
    refresh();
    if (!meetingId || !enabled) return () => { sequence.current++; };
    window.addEventListener('focus', refresh);
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => {
      sequence.current++;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [meetingId, enabled, refresh]);

  const act = async (operation, successMessage) => {
    if (saving || !scope.current.enabled || scope.current.meetingId !== meetingId) return { ok: false, message: '요청을 처리할 수 없습니다.' };
    setSaving(true);
    try {
      await operation();
      if (scope.current.meetingId !== meetingId || !scope.current.enabled) return { ok: false, message: '정모가 변경됐습니다.' };
      const confirmed = await refresh();
      return { ok: Boolean(confirmed), message: confirmed ? successMessage : '저장은 완료됐지만 최신 목록 확인이 필요합니다.' };
    } catch (error) {
      await refresh();
      return { ok: false, message: String(error?.message || '').includes('PARTNER_VERSION_CONFLICT')
        ? '다른 화면에서 요청이 변경됐습니다. 다시 확인해주세요.' : '요청을 저장하지 못했습니다. 상태를 확인해주세요.' };
    } finally {
      if (scope.current.meetingId === meetingId) setSaving(false);
    }
  };

  const scoped = state.meetingId === meetingId && enabled;
  return {
    rows: scoped ? state.rows : [],
    loading: Boolean(enabled && (!scoped || state.loading)),
    error: scoped ? state.error : '',
    saving, refresh,
    save: (guestName, version) => act(
      () => api.setGuestPartnerIntent({ meetingId, guestName, version }),
      guestName ? '게스트 희망 파트너 요청을 접수했어요. 운영진 연결을 기다려주세요.' : '게스트 희망 파트너 요청을 취소했어요.',
    ),
    link: ({ requesterId, guestId, intentVersion, partnerVersion }) => act(
      () => api.resolveGuestPartnerIntent({ meetingId, requesterId, guestId, intentVersion, partnerVersion }),
      '게스트 희망 파트너를 연결했어요.',
    ),
    dismiss: ({ requesterId, intentVersion }) => act(
      () => api.dismissGuestPartnerIntent({ meetingId, requesterId, intentVersion }),
      '연결 대기 요청을 정리했어요.',
    ),
  };
}
