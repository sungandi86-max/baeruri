const FIELD_OPERATIONS_REFRESH_EVENT = "baeruri:field-operations-refresh";

export function createFieldOperationsRefreshBus({
  target = typeof window !== "undefined" ? window : null,
  setTimer = (callback) => window.setTimeout(callback, 120),
  clearTimer = (timer) => window.clearTimeout(timer),
} = {}) {
  const emit = ({ meetingId, source }) => {
    if (!target || !meetingId || !source) return;
    target.dispatchEvent(new CustomEvent(FIELD_OPERATIONS_REFRESH_EVENT, { detail: { meetingId: String(meetingId), source } }));
  };

  const subscribe = ({ meetingId, sources, onRefresh }) => {
    if (!target || !meetingId || !sources?.length || typeof onRefresh !== "function") return () => {};
    const accepted = new Set(sources);
    const pending = new Set();
    let timer = null;
    const flush = () => {
      timer = null;
      if (!pending.size) return;
      const nextSources = [...pending];
      pending.clear();
      onRefresh({ meetingId: String(meetingId), sources: nextSources });
    };
    const handle = (event) => {
      const detail = event.detail || {};
      if (String(detail.meetingId) !== String(meetingId) || !accepted.has(detail.source)) return;
      pending.add(detail.source);
      if (timer != null) clearTimer(timer);
      timer = setTimer(flush);
    };
    target.addEventListener(FIELD_OPERATIONS_REFRESH_EVENT, handle);
    return () => {
      target.removeEventListener(FIELD_OPERATIONS_REFRESH_EVENT, handle);
      if (timer != null) clearTimer(timer);
      pending.clear();
    };
  };

  return { emit, subscribe };
}

const browserBus = createFieldOperationsRefreshBus();

export const emitFieldOperationsRefresh = browserBus.emit;
export const subscribeFieldOperationsRefresh = browserBus.subscribe;
