import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as meetingChat from "../services/meetingChat";
import {
  createMeetingChatCoordinator,
  createMeetingChatOperationScope,
  createMeetingChatSendAction,
  MEETING_CHAT_EMPTY_ACCESS,
  MEETING_CHAT_PAGE_SIZE,
  hasMoreMeetingChatMessages,
  mergeMeetingChatMessages,
} from "../utils/meetingChatState";

const initialState = () => ({
  access: MEETING_CHAT_EMPTY_ACCESS,
  messages: [],
  unread: 0,
  hasMore: true,
  error: "",
  loading: true,
  realtime: "connecting",
  sending: false,
});

export function useMeetingChat({ meetingId, authUserId, enabled = true }, api = meetingChat) {
  const [state, setState] = useState(initialState);
  const sendAction = useRef(null);
  const operationScope = useRef(null);
  const loadingOlder = useRef(false);
  if (!operationScope.current) operationScope.current = createMeetingChatOperationScope();
  const coordinator = useMemo(() => createMeetingChatCoordinator({
    api,
    onSnapshot: (snapshot) => setState((current) => ({ ...current, ...snapshot })),
    onStatus: (realtime) => setState((current) => ({ ...current, realtime })),
  }), [api]);

  if (!sendAction.current) {
    sendAction.current = createMeetingChatSendAction({
      createId: () => crypto.randomUUID(), send: api.sendMeetingChatMessage, canRetry: api.isMeetingChatRetryable,
    });
  }

  useEffect(() => {
    operationScope.current.enter();
    loadingOlder.current = false;
    setState(initialState());
    sendAction.current = createMeetingChatSendAction({
      createId: () => crypto.randomUUID(), send: api.sendMeetingChatMessage, canRetry: api.isMeetingChatRetryable,
    });
    void coordinator.activate({ meetingId, authUserId, enabled });
    const recover = () => { if (document.visibilityState === "visible") void coordinator.refresh(); };
    const focus = () => { void coordinator.refresh(); };
    document.addEventListener("visibilitychange", recover);
    window.addEventListener("focus", focus);
    return () => {
      document.removeEventListener("visibilitychange", recover);
      window.removeEventListener("focus", focus);
      void coordinator.stop();
    };
  }, [meetingId, authUserId, enabled, coordinator]);

  const handleOperationError = useCallback(async (error) => {
    const handling = await coordinator.handleOperationError(error);
    if (handling.accessLost) sendAction.current.clear();
    else setState((current) => ({ ...current, error: handling.message }));
    return handling;
  }, [coordinator]);

  const finishSend = useCallback(async (operation, scopeVersion) => {
    setState((current) => ({ ...current, sending: true, error: "" }));
    const result = await operation;
    if (!operationScope.current.isCurrent(scopeVersion)) return { ok: false, ignored: true };
    if (result.ok) {
      await coordinator.refresh();
      if (!operationScope.current.isCurrent(scopeVersion)) return { ok: false, ignored: true };
    }
    let errorMessage = "";
    if (!result.ok) {
      const handling = await handleOperationError(result.error);
      if (result.error?.code === "55000" || !api.isMeetingChatRetryable(result.error)) sendAction.current.clear();
      errorMessage = handling.message;
      if (!operationScope.current.isCurrent(scopeVersion)) return { ok: false, ignored: true };
    }
    setState((current) => ({ ...current, sending: false, error: errorMessage }));
    return result;
  }, [api, coordinator, handleOperationError]);

  const send = useCallback((body, messageKind = "message") => {
    if (sendAction.current.busy()) return Promise.resolve({ ok: false, busy: true });
    const scopeVersion = operationScope.current.current();
    return finishSend(sendAction.current.run({ meetingId, body, messageKind }), scopeVersion);
  }, [finishSend, meetingId]);
  const retrySend = useCallback(() => {
    if (sendAction.current.busy()) return Promise.resolve({ ok: false, busy: true });
    const scopeVersion = operationScope.current.current();
    return finishSend(sendAction.current.retry(), scopeVersion);
  }, [finishSend]);
  const loadOlder = useCallback(async () => {
    if (!state.hasMore || loadingOlder.current) return [];
    const oldest = state.messages[0];
    if (!oldest) return [];
    const scopeVersion = operationScope.current.current();
    loadingOlder.current = true;
    try {
      const older = await api.fetchMeetingChatMessages({
        meetingId,
        before: { createdAt: oldest.created_at, id: oldest.id },
        limit: MEETING_CHAT_PAGE_SIZE,
      });
      if (!operationScope.current.isCurrent(scopeVersion)) return [];
      setState((current) => ({
        ...current,
        messages: mergeMeetingChatMessages(older, current.messages),
        hasMore: hasMoreMeetingChatMessages(older),
      }));
      return older;
    } catch (error) {
      if (!operationScope.current.isCurrent(scopeVersion)) return [];
      await handleOperationError(error);
      return [];
    } finally {
      if (operationScope.current.isCurrent(scopeVersion)) loadingOlder.current = false;
    }
  }, [api, handleOperationError, meetingId, state.hasMore, state.messages]);
  const markRead = useCallback(async (lastReadAt) => {
    const scopeVersion = operationScope.current.current();
    try {
      await api.markMeetingChatRead({ meetingId, lastReadAt });
      if (!operationScope.current.isCurrent(scopeVersion)) return false;
      await coordinator.refresh();
      return true;
    } catch (error) {
      if (!operationScope.current.isCurrent(scopeVersion)) return false;
      await handleOperationError(error);
      return false;
    }
  }, [api, coordinator, handleOperationError, meetingId]);
  const removeMessage = useCallback(async (messageId) => {
    const scopeVersion = operationScope.current.current();
    try {
      await api.deleteMeetingChatMessage({ meetingId, messageId });
      if (!operationScope.current.isCurrent(scopeVersion)) return false;
      await coordinator.refresh();
      return true;
    } catch (error) {
      if (!operationScope.current.isCurrent(scopeVersion)) return false;
      await handleOperationError(error);
      return false;
    }
  }, [api, coordinator, handleOperationError, meetingId]);

  return {
    ...state,
    refresh: coordinator.refresh,
    loadOlder,
    send,
    retrySend,
    retryPending: Boolean(sendAction.current.pending()),
    markRead,
    removeMessage,
  };
}
