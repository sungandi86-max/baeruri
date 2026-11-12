import { createPreferredPartnerMatch, partnerErrorMessage } from "../services/meetingPartners";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resolveSupabaseMeeting } from "../services/guestApplications";
import { emitFieldOperationsRefresh } from "../utils/fieldOperationsRefresh";
import {
  cancelCourtMatch,
  createCourtMatch,
  fetchApprovedCourtMembers,
  fetchCourtMatches,
  finishCourtMatch,
  getCourtMatchMutationErrorMessage,
  removeCourtMatchesChannel,
  sortCourtMatches,
  startCourtMatch,
  subscribeToCourtMatches,
  updateCourtMatchPlayers,
} from "../services/courtMatches";

export function useCourtMatches({ event, enabled, canManage = false }) {
  const [meeting, setMeeting] = useState(null);
  const [matches, setMatches] = useState([]);
  const [approvedMembers, setApprovedMembers] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [realtimeStatus, setRealtimeStatus] = useState(enabled ? "connecting" : "off");
  const loadId = useRef(0);
  const realtimeRefreshTimer = useRef(null);
  const matchesRef = useRef([]);
  const mutationInFlightRef = useRef(new Set());

  useEffect(() => {
    matchesRef.current = matches;
  }, [matches]);

  const refresh = useCallback(async ({ silent = false } = {}) => {
    if (!enabled || !event) {
      setMeeting(null);
      setMatches([]);
      matchesRef.current = [];
      setApprovedMembers([]);
      setLoading(false);
      setRealtimeStatus("off");
      return null;
    }
    const requestId = ++loadId.current;
    if (!silent) setLoading(true);
    setErrorMessage("");
    try {
      const resolvedMeeting = await resolveSupabaseMeeting(event);
      if (requestId !== loadId.current) return null;
      setMeeting(resolvedMeeting);
      if (!resolvedMeeting) {
        setMatches([]);
        matchesRef.current = [];
        setApprovedMembers([]);
        setRealtimeStatus("unavailable");
        return null;
      }
      const [rows, memberRows] = await Promise.all([
        fetchCourtMatches(resolvedMeeting.id),
        canManage ? fetchApprovedCourtMembers() : Promise.resolve([]),
      ]);
      if (requestId === loadId.current) {
        setMatches(rows);
        matchesRef.current = rows;
        setApprovedMembers(memberRows);
      }
      return resolvedMeeting;
    } catch {
      if (requestId === loadId.current) {
        setErrorMessage("코트 경기 정보를 불러오지 못했어요. 잠시 후 다시 시도해주세요.");
        setRealtimeStatus("error");
      }
      return null;
    } finally {
      if (!silent && requestId === loadId.current) setLoading(false);
    }
  }, [canManage, enabled, event]);

  useEffect(() => {
    let channel = null;
    let active = true;
    let subscriptionReady = false;
    const scheduleRefresh = () => {
      if (!subscriptionReady) return;
      window.clearTimeout(realtimeRefreshTimer.current);
      realtimeRefreshTimer.current = window.setTimeout(() => {
        if (active) void refresh({ silent: true });
      }, 120);
    };
    refresh().then((resolvedMeeting) => {
      if (!active || !resolvedMeeting) return;
      subscriptionReady = true;
      setRealtimeStatus("connecting");
      channel = subscribeToCourtMatches({
        meetingId: resolvedMeeting.id,
        onChange: (payload) => {
          if (!active) return;
          setMatches((current) => {
            const nextMatches = applyRealtimeChange(current, payload);
            matchesRef.current = nextMatches;
            return nextMatches;
          });
          emitFieldOperationsRefresh({ meetingId: resolvedMeeting.id, source: "matches" });
          scheduleRefresh();
        },
        onStatus: (status) => {
          if (!active) return;
          if (status === "SUBSCRIBED") { setRealtimeStatus("connected"); scheduleRefresh(); }
          else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) setRealtimeStatus("error");
        },
      });
    });
    const recover = () => { if (document.visibilityState === "visible") scheduleRefresh(); };
    window.addEventListener("focus", scheduleRefresh);
    window.addEventListener("online", scheduleRefresh);
    document.addEventListener("visibilitychange", recover);
    return () => {
      active = false;
      loadId.current += 1;
      window.clearTimeout(realtimeRefreshTimer.current);
      window.removeEventListener("focus", scheduleRefresh);
      window.removeEventListener("online", scheduleRefresh);
      document.removeEventListener("visibilitychange", recover);
      if (channel) removeCourtMatchesChannel(channel);
    };
  }, [refresh]);

  const runMutation = async ({ key, matchId = null, operation, errorMessage = getCourtMatchMutationErrorMessage }) => {
    if (mutationInFlightRef.current.has(key)) return { ok: false, message: "요청을 처리하고 있어요. 잠시만 기다려주세요." };
    mutationInFlightRef.current.add(key);
    setSaving(hasPendingMutations(mutationInFlightRef.current));
    try {
      const match = matchId ? matchesRef.current.find((item) => String(item.id) === String(matchId)) : null;
      if (matchId && (!match || !Number.isInteger(Number(match.mutation_version)))) {
        await refresh();
        return { ok: false, message: "경기 정보가 변경됐어요. 최신 상태에서 다시 시도해주세요." };
      }
      const updated = await operation(match);
      const mutationResult = applyMutationResult(matchesRef.current, updated);
      if (!mutationResult.applied) await refresh();
      else {
        matchesRef.current = mutationResult.matches;
        setMatches(mutationResult.matches);
      }
      return { ok: true, match: updated };
    } catch (error) {
      if (["40001", "PT409", "23505", "23514", "55000", "P0002"].includes(error?.code)) await refresh();
      return { ok: false, message: errorMessage(error) };
    } finally {
      mutationInFlightRef.current.delete(key);
      setSaving(hasPendingMutations(mutationInFlightRef.current));
    }
  };

  const createAndStart = async ({ courtNumber, playerIds, preferredRevision }) => {
    if (!meeting) return { ok: false, message: "정모의 Supabase 연결을 먼저 확인해주세요." };
    const matchNumber = matchesRef.current.reduce((max, match) => Math.max(max, Number(match.match_number) || 0), 0) + 1;
    return runMutation({
      key: `create:${courtNumber}`,
      operation: () => preferredRevision !== undefined
        ? createPreferredPartnerMatch({ meetingId: meeting.id, courtNumber, playerIds, revision: preferredRevision })
        : createCourtMatch({ meetingId: meeting.id, matchNumber, courtNumber, playerIds }),
      errorMessage: preferredRevision !== undefined ? partnerErrorMessage : getCourtMatchMutationErrorMessage,
    });
  };

  const start = async (matchId) => {
    if (!meeting) return { ok: false, message: "정모의 Supabase 연결을 먼저 확인해주세요." };
    return runMutation({ key: `match:${matchId}`, matchId, operation: (match) => startCourtMatch({ meetingId: meeting.id, matchId, expectedVersion: match.mutation_version }) });
  };

  const finish = async (matchId, resultCode) => {
    if (!meeting) return { ok: false, message: "정모의 Supabase 연결을 먼저 확인해주세요." };
    return runMutation({ key: `match:${matchId}`, matchId, operation: (match) => finishCourtMatch({ meetingId: meeting.id, matchId, expectedVersion: match.mutation_version, resultCode }) });
  };

  const replacePlayers = async (matchId, playerIds) => {
    if (!canManage) return { ok: false, message: "운영진만 선수를 교체할 수 있어요." };
    if (!meeting) return { ok: false, message: "정모의 Supabase 연결을 먼저 확인해주세요." };
    return runMutation({ key: `match:${matchId}`, matchId, operation: (match) => updateCourtMatchPlayers({ meetingId: meeting.id, matchId, expectedVersion: match.mutation_version, playerIds }) });
  };

  const cancel = async (matchId) => {
    if (!canManage) return { ok: false, message: "운영진만 경기를 취소할 수 있어요." };
    if (!meeting) return { ok: false, message: "정모의 Supabase 연결을 먼저 확인해주세요." };
    return runMutation({ key: `match:${matchId}`, matchId, operation: (match) => cancelCourtMatch({ meetingId: meeting.id, matchId, expectedVersion: match.mutation_version }) });
  };

  const memberMap = useMemo(() => buildMatchMemberMap(matches), [matches]);
  return { meeting, matches, approvedMembers, memberMap, loading, saving, errorMessage, realtimeStatus, refresh, createAndStart, start, finish, replacePlayers, cancel };
}

function applyRealtimeChange(current, payload) {
  if (payload.eventType === "DELETE") return current.filter((match) => match.id !== payload.old?.id);
  if (!payload.new?.id) return current;
  const previous = current.find((match) => match.id === payload.new.id) || {};
  const previousVersion = Number(previous.mutation_version);
  const incomingVersion = Number(payload.new.mutation_version);
  if (Number.isInteger(previousVersion) && (!Number.isInteger(incomingVersion) || previousVersion >= incomingVersion)) return current;
  return upsertMatch(current, { ...previous, ...payload.new });
}

function applyMutationResult(current, match) {
  const previous = current.find((item) => item.id === match.id);
  if (!previous) return { matches: upsertMatch(current, match), applied: true };
  const previousVersion = Number(previous.mutation_version);
  const incomingVersion = Number(match.mutation_version);
  if (Number.isInteger(previousVersion) && (!Number.isInteger(incomingVersion) || previousVersion >= incomingVersion)) {
    return { matches: current, applied: false };
  }
  return { matches: upsertMatch(current, { ...previous, ...match }), applied: true };
}

function hasPendingMutations(inFlight) {
  return inFlight.size > 0;
}

function upsertMatch(current, match) {
  return sortCourtMatches([...current.filter((item) => item.id !== match.id), match]);
}

function buildMatchMemberMap(matches) {
  const map = new Map();
  matches.forEach((match) => {
    [1, 2, 3, 4].forEach((index) => {
      const id = match[`player${index}_member_id`];
      const member = match[`player${index}`];
      if (id && member) map.set(String(id), member);
    });
  });
  return map;
}
