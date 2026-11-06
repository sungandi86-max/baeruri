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

export function createOperatorPartnerOperationScope() {
  let scopeVersion = 0;
  let activeSaveToken = null;
  return {
    enterScope() {
      scopeVersion += 1;
      activeSaveToken = null;
      return scopeVersion;
    },
    begin(expectedScopeVersion) {
      if (expectedScopeVersion !== scopeVersion) return null;
      const saveToken = Symbol('operator-partner-operation');
      activeSaveToken = saveToken;
      return { scopeVersion, saveToken };
    },
    isCurrent(operation) {
      return Boolean(operation
        && operation.scopeVersion === scopeVersion
        && operation.saveToken === activeSaveToken);
    },
    finish(operation) {
      if (!operation
        || operation.scopeVersion !== scopeVersion
        || operation.saveToken !== activeSaveToken) return false;
      activeSaveToken = null;
      return true;
    },
  };
}

function ignoredSaveResult() {
  return { ok: false, ignored: true, message: '' };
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
    if (!isCurrent(frozen)) return ignoredSaveResult();
    await refresh();
    if (!isCurrent(frozen)) return ignoredSaveResult();
    return { ok: false, message: api.partnerErrorMessage(error) };
  }
  if (!isCurrent(frozen)) return ignoredSaveResult();
  const context = await refresh();
  if (!isCurrent(frozen)) return ignoredSaveResult();
  if (!refreshedContextConfirmsSave(context, frozen, partnerId, result)) {
    return { ok: false, message: api.partnerErrorMessage(new Error('PARTNER_REFRESH_UNCONFIRMED')) };
  }
  return { ok: true, message: successMessage({ partnerId, version: frozen.version, result }) };
}

export function useOperatorMeetingPartners({ meetingId, enabled }, api = partnerService) {
  const [state, setState] = useState({ meetingId: null, requests: [], participants: [], revision: '', loading: false, error: '' });
  const [savingRequesterId, setSavingRequesterId] = useState(null);
  const activeScope = useRef({ meetingId: null, enabled: false, scopeVersion: null });
  const saveGate = useRef(createOperatorPartnerSaveGate());
  const operationScope = useRef(createOperatorPartnerOperationScope());
  const coordinator = useRef(null);
  if (!coordinator.current) {
    coordinator.current = createOperatorMeetingPartnerCoordinator({
      api,
      onContext: (contextMeetingId, context) => setState({ ...context, meetingId: contextMeetingId, loading: false, error: '' }),
      onError: (contextMeetingId) => setState({ meetingId: contextMeetingId, requests: [], participants: [], revision: '', loading: false, error: '운영진 희망 파트너 정보를 불러오지 못했습니다. 서버 연결을 확인해주세요.' }),
    });
  }

  useEffect(() => {
    const scopeVersion = operationScope.current.enterScope();
    activeScope.current = { meetingId, enabled, scopeVersion };
    saveGate.current.reset();
    setSavingRequesterId(null);
    return () => {
      if (activeScope.current.scopeVersion !== scopeVersion) return;
      operationScope.current.enterScope();
      activeScope.current = { meetingId: null, enabled: false, scopeVersion: null };
      saveGate.current.reset();
    };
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
    if (!activeScope.current.enabled || activeScope.current.meetingId !== meetingId) return ignoredSaveResult();
    const currentRequest = state.requests.find((request) => request.requester_id === requesterId && request.request_version === version);
    const snapshot = {
      meetingId,
      requesterId,
      currentPartnerId: currentRequest?.partner_id ?? (version === 0 ? null : undefined),
      version,
      scopeVersion: activeScope.current.scopeVersion,
    };
    const gated = await saveGate.current.run(async () => {
      const operation = operationScope.current.begin(snapshot.scopeVersion);
      if (!operation) return ignoredSaveResult();
      setSavingRequesterId(requesterId);
      try {
        return await executeOperatorPartnerSave({
          api,
          snapshot,
          partnerId,
          isCurrent: () => operationScope.current.isCurrent(operation)
            && activeScope.current.enabled
            && activeScope.current.meetingId === snapshot.meetingId
            && activeScope.current.scopeVersion === snapshot.scopeVersion,
          refresh,
        });
      } finally {
        if (operationScope.current.finish(operation)) setSavingRequesterId(null);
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
