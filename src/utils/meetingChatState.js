export const MEETING_CHAT_EMPTY_ACCESS = Object.freeze({
  can_read: false,
  can_write: false,
  actor_kind: "none",
  reason: "unavailable",
});
export const MEETING_CHAT_PAGE_SIZE = 50;

export function hasMoreMeetingChatMessages(page, limit = MEETING_CHAT_PAGE_SIZE) {
  return Array.isArray(page) && page.length === limit;
}

export function mergeMeetingChatMessages(current, incoming) {
  const byId = new Map(current.map((message) => [message.id, message]));
  incoming.forEach((message) => byId.set(message.id, message));
  return [...byId.values()].sort((left, right) =>
    String(left.created_at).localeCompare(String(right.created_at)) || String(left.id).localeCompare(String(right.id)));
}

export function createMeetingChatCoordinator({ api, onSnapshot, onStatus }) {
  let scope = null;
  let subscription = null;
  let requestId = 0;
  let idle = Promise.resolve();

  const stopSubscription = () => {
    const current = subscription;
    subscription = null;
    if (current) void current.stop();
  };
  const revoke = (error, deniedAccess = MEETING_CHAT_EMPTY_ACCESS) => {
    requestId += 1;
    stopSubscription();
    onSnapshot({
      access: deniedAccess,
      messages: [],
      unread: 0,
      hasMore: false,
      error: api.getMeetingChatErrorMessage(error),
      loading: false,
    });
    onStatus("revoked");
  };
  const refresh = () => {
    const currentScope = scope;
    const currentRequest = ++requestId;
    if (!currentScope?.enabled) return Promise.resolve(null);
    const operation = (async () => {
      try {
        const access = await api.fetchMeetingChatAccess(currentScope.meetingId);
        if (currentScope !== scope || currentRequest !== requestId) return null;
        if (!access.can_read) {
          revoke({ code: "42501" }, access);
          return null;
        }
        const [messages, unread] = await Promise.all([
          api.fetchMeetingChatMessages({ meetingId: currentScope.meetingId }),
          api.fetchMeetingChatUnreadCount(currentScope.meetingId),
        ]);
        if (currentScope !== scope || currentRequest !== requestId) return null;
        const snapshot = {
          access,
          messages: mergeMeetingChatMessages([], messages),
          unread,
          hasMore: hasMoreMeetingChatMessages(messages),
          error: "",
          loading: false,
        };
        onSnapshot(snapshot);
        return snapshot;
      } catch (error) {
        if (currentScope !== scope || currentRequest !== requestId) return null;
        if (api.isMeetingChatAccessLoss(error)) {
          revoke(error);
          return null;
        }
        onSnapshot({ access: MEETING_CHAT_EMPTY_ACCESS, messages: [], unread: 0, hasMore: false, error: api.getMeetingChatErrorMessage(error), loading: false });
        onStatus("error");
        return null;
      }
    })();
    idle = operation;
    return operation;
  };
  const scheduleRefresh = () => {
    idle = refresh();
    return idle;
  };

  return {
    activate(nextScope) {
      requestId += 1;
      stopSubscription();
      scope = { ...nextScope };
      if (!scope.enabled || !scope.meetingId || !scope.authUserId) {
        onSnapshot({ access: MEETING_CHAT_EMPTY_ACCESS, messages: [], unread: 0, hasMore: false, error: "", loading: false });
        return Promise.resolve(null);
      }
      onSnapshot({ access: MEETING_CHAT_EMPTY_ACCESS, messages: [], unread: 0, hasMore: true, error: "", loading: true });
      const subscribedScope = scope;
      subscription = api.subscribeMeetingChat({
        meetingId: scope.meetingId,
        onInvalidation: () => { if (scope === subscribedScope) scheduleRefresh(); },
        onStatus: (status) => {
          if (scope !== subscribedScope) return;
          if (status === "SUBSCRIBED") {
            onStatus("connected");
            scheduleRefresh();
          } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
            onStatus("error");
          }
        },
      });
      return scheduleRefresh();
    },
    refresh: scheduleRefresh,
    async handleOperationError(error) {
      if (api.isMeetingChatAccessLoss(error)) {
        revoke(error);
        return { accessLost: true, message: api.getMeetingChatErrorMessage(error) };
      }
      if (error?.code === "55000" || String(error?.message || "").includes("MEETING_CHAT_READ_ONLY")) await scheduleRefresh();
      return { accessLost: false, message: api.getMeetingChatErrorMessage(error) };
    },
    whenIdle: () => idle,
    async stop() {
      requestId += 1;
      scope = null;
      const current = subscription;
      subscription = null;
      if (current) await current.stop();
    },
  };
}

export function createMeetingChatSendAction({ createId, send, canRetry = () => true }) {
  let retryRequest = null;
  let active = false;
  const execute = async (request) => {
    if (active) return { ok: false, error: new Error("MEETING_CHAT_SEND_BUSY") };
    active = true;
    try {
      const value = await send(request);
      retryRequest = null;
      return { ok: true, value };
    } catch (error) {
      retryRequest = canRetry(error) ? request : null;
      return { ok: false, error };
    } finally {
      active = false;
    }
  };
  return {
    run(input) {
      if (active) return Promise.resolve({ ok: false, error: new Error("MEETING_CHAT_SEND_BUSY") });
      const request = { ...input, clientMessageId: createId() };
      retryRequest = request;
      return execute(request);
    },
    retry() {
      if (!retryRequest) return Promise.resolve({ ok: false, error: new Error("MEETING_CHAT_NOTHING_TO_RETRY") });
      return execute(retryRequest);
    },
    busy: () => active,
    clear: () => { retryRequest = null; },
    pending: () => retryRequest,
  };
}

export function createMeetingChatOperationScope() {
  let version = 0;
  return { enter: () => ++version, current: () => version, isCurrent: (candidate) => candidate === version };
}
