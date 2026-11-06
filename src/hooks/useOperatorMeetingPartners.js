import { useCallback, useEffect, useRef, useState } from 'react';
import * as partnerService from '../services/meetingPartners';

function successMessage({ partnerId, version, result }) {
  if (!partnerId) return result ? '희망 파트너 신청을 취소했습니다.' : '이미 희망 파트너 신청이 없습니다.';
  return version > 0 ? '희망 파트너를 변경했습니다.' : '희망 파트너를 지정했습니다.';
}

export async function executeOperatorPartnerSave({ api, snapshot, partnerId, isCurrent, refresh }) {
  const frozen = { meetingId: snapshot.meetingId, requesterId: snapshot.requesterId, version: snapshot.version };
  let result;
  try {
    result = await api.saveOperatorMeetingPartnerRequest({ ...frozen, partnerId });
  } catch (error) {
    if (isCurrent(frozen)) await refresh();
    return { ok: false, message: api.partnerErrorMessage(error) };
  }
  if (!isCurrent(frozen)) return { ok: false, message: '정모 선택이 변경됐습니다.' };
  await refresh();
  return { ok: true, message: successMessage({ partnerId, version: frozen.version, result }) };
}

export function useOperatorMeetingPartners({ meetingId, enabled }, api = partnerService) {
  const [state, setState] = useState({ meetingId: null, requests: [], participants: [], revision: '', loading: false, error: '' });
  const [savingRequesterId, setSavingRequesterId] = useState(null);
  const sequence = useRef(0);
  const activeScope = useRef({ meetingId, enabled });
  const savingRef = useRef(false);

  useEffect(() => {
    activeScope.current = { meetingId, enabled };
    savingRef.current = false;
    setSavingRequesterId(null);
  }, [meetingId, enabled]);

  const refresh = useCallback(async () => {
    if (!enabled || !meetingId || activeScope.current.meetingId !== meetingId || !activeScope.current.enabled) return null;
    const id = ++sequence.current;
    setState((old) => ({ ...old, loading: true, error: '' }));
    try {
      const context = await api.fetchOperatorMeetingPartnerContext(meetingId);
      if (id !== sequence.current || activeScope.current.meetingId !== meetingId) return null;
      setState({ ...context, meetingId, loading: false, error: '' });
      return context;
    } catch {
      if (id === sequence.current && activeScope.current.meetingId === meetingId) {
        setState({ meetingId, requests: [], participants: [], revision: '', loading: false, error: '운영진 희망 파트너 정보를 불러오지 못했습니다. 서버 연결을 확인해주세요.' });
      }
      return null;
    }
  }, [enabled, meetingId, api]);

  useEffect(() => {
    refresh();
    if (!enabled || !meetingId) return () => { sequence.current += 1; };
    const stop = api.subscribeMeetingPartners(meetingId, refresh);
    return () => { sequence.current += 1; stop(); };
  }, [enabled, meetingId, refresh, api]);

  const saveForMember = async ({ requesterId, partnerId, version }) => {
    if (!enabled || !meetingId) return { ok: false, message: '서버 연결을 확인해주세요.' };
    if (savingRef.current) return { ok: false, message: '저장 중입니다. 잠시 후 다시 시도해주세요.' };
    const snapshot = { meetingId, requesterId, version };
    savingRef.current = true;
    setSavingRequesterId(requesterId);
    try {
      return await executeOperatorPartnerSave({
        api,
        snapshot,
        partnerId,
        isCurrent: () => activeScope.current.enabled && activeScope.current.meetingId === snapshot.meetingId,
        refresh,
      });
    } finally {
      if (activeScope.current.meetingId === snapshot.meetingId) {
        savingRef.current = false;
        setSavingRequesterId(null);
      }
    }
  };

  const scoped = state.meetingId === meetingId && enabled;
  return {
    requests: scoped ? state.requests : [],
    participants: scoped ? state.participants : [],
    revision: scoped ? state.revision : '',
    ready: Boolean(scoped && state.revision && !state.loading && !state.error),
    loading: enabled && (!scoped || state.loading),
    error: scoped ? state.error : '',
    saving: savingRequesterId !== null,
    savingRequesterId,
    saveForMember,
    refresh,
  };
}
