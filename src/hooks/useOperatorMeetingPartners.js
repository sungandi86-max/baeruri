import { useCallback, useEffect, useRef, useState } from 'react';
import * as partnerService from '../services/meetingPartners';

function successMessage({ partnerId, version, result }) {
  if (!partnerId) return result ? '희망 파트너 신청을 취소했습니다.' : '이미 희망 파트너 신청이 없습니다.';
  return version > 0 ? '희망 파트너를 변경했습니다.' : '희망 파트너를 지정했습니다.';
}

function refreshedContextConfirmsSave(context, snapshot, partnerId, result) {
  if (!context || !Array.isArray(context.requests)) return false;
  const request = context.requests.find((item) => item.meeting_id === snapshot.meetingId && item.requester_id === snapshot.requesterId);
  if (result == null) return !request;
  return Boolean(request
    && (request.partner_id ?? null) === (partnerId || null)
    && request.request_version === result.request_version);
}

export function createOperatorPartnerSaveGate() {
  let activeToken = null;
  return {
    reset() { activeToken = null; },
    async run(operation) {
      if (activeToken) return { accepted: false };
      const token = Symbol('operator-partner-save');
      activeToken = token;
      try {
        return { accepted: true, value: await operation() };
      } finally {
        if (activeToken === token) activeToken = null;
      }
    },
  };
}

export function createOperatorMeetingPartnerCoordinator({ api, onContext, onError }) {
  let meetingId = null;
  let enabled = false;
  let generation = 0;
  let refreshSequence = 0;
  let stop = null;

  const refresh = async () => {
    if (!enabled || !meetingId) return null;
    const currentGeneration = generation;
    const currentMeetingId = meetingId;
    const currentRefreshSequence = ++refreshSequence;
    try {
      const context = await api.fetchOperatorMeetingPartnerContext(currentMeetingId);
      if (generation !== currentGeneration || meetingId !== currentMeetingId || refreshSequence !== currentRefreshSequence) return null;
      onContext(currentMeetingId, context);
      return context;
    } catch (error) {
      if (generation === currentGeneration && meetingId === currentMeetingId && refreshSequence === currentRefreshSequence) onError(currentMeetingId, error);
      return null;
    }
  };

  const activate = (nextMeetingId, nextEnabled) => {
    if (stop) stop();
    stop = null;
    generation += 1;
    meetingId = nextMeetingId;
    enabled = nextEnabled;
    const currentGeneration = generation;
    if (enabled && meetingId) {
      stop = api.subscribeMeetingPartners(meetingId, refresh);
      refresh();
    }
    return () => {
      if (generation !== currentGeneration) return;
      generation += 1;
      if (stop) stop();
      stop = null;
      meetingId = null;
      enabled = false;
    };
  };

  return { activate, refresh };
}

export async function executeOperatorPartnerSave({ api, snapshot, partnerId, isCurrent, refresh }) {
  const frozen = {
    meetingId: snapshot.meetingId,
    requesterId: snapshot.requesterId,
    currentPartnerId: snapshot.currentPartnerId,
    version: snapshot.version,
  };
  let result;
  try {
    result = await api.saveOperatorMeetingPartnerRequest({ ...frozen, partnerId });
  } catch (error) {
    if (isCurrent(frozen)) await refresh();
    return { ok: false, message: api.partnerErrorMessage(error) };
  }
  if (!isCurrent(frozen)) return { ok: false, message: '정모 선택이 변경됐습니다.' };
  const context = await refresh();
  if (!refreshedContextConfirmsSave(context, frozen, partnerId, result)) {
    return { ok: false, message: api.partnerErrorMessage(new Error('PARTNER_REFRESH_UNCONFIRMED')) };
  }
  return { ok: true, message: successMessage({ partnerId, version: frozen.version, result }) };
}

export function useOperatorMeetingPartners({ meetingId, enabled }, api = partnerService) {
  const [state, setState] = useState({ meetingId: null, requests: [], participants: [], revision: '', loading: false, error: '' });
  const [savingRequesterId, setSavingRequesterId] = useState(null);
  const activeScope = useRef({ meetingId, enabled });
  const saveGate = useRef(createOperatorPartnerSaveGate());
  const coordinator = useRef(null);
  if (!coordinator.current) {
    coordinator.current = createOperatorMeetingPartnerCoordinator({
      api,
      onContext: (contextMeetingId, context) => setState({ ...context, meetingId: contextMeetingId, loading: false, error: '' }),
      onError: (contextMeetingId) => setState({ meetingId: contextMeetingId, requests: [], participants: [], revision: '', loading: false, error: '운영진 희망 파트너 정보를 불러오지 못했습니다. 서버 연결을 확인해주세요.' }),
    });
  }

  useEffect(() => {
    activeScope.current = { meetingId, enabled };
    saveGate.current.reset();
    setSavingRequesterId(null);
  }, [meetingId, enabled]);

  const refresh = useCallback(async () => {
    if (!enabled || !meetingId || activeScope.current.meetingId !== meetingId || !activeScope.current.enabled) return null;
    setState((old) => ({ ...old, loading: true, error: '' }));
    return coordinator.current.refresh();
  }, [enabled, meetingId]);

  useEffect(() => {
    return coordinator.current.activate(meetingId, enabled);
  }, [enabled, meetingId]);

  const saveForMember = async ({ requesterId, partnerId, version }) => {
    if (!enabled || !meetingId) return { ok: false, message: '서버 연결을 확인해주세요.' };
    const currentRequest = state.requests.find((request) => request.requester_id === requesterId && request.request_version === version);
    const snapshot = { meetingId, requesterId, currentPartnerId: currentRequest?.partner_id ?? (version === 0 ? null : undefined), version };
    const gated = await saveGate.current.run(async () => {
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
        if (activeScope.current.meetingId === snapshot.meetingId) setSavingRequesterId(null);
      }
    });
    return gated.accepted ? gated.value : { ok: false, message: '저장 중입니다. 잠시 후 다시 시도해주세요.' };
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
