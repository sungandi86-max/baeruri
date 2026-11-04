import { createPreferredPartnerMatch, partnerErrorMessage } from "../services/meetingPartners";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resolveSupabaseMeeting } from "../services/guestApplications";
import {
  COURT_MATCH_STATUS,
  createCourtMatch,
  fetchApprovedCourtMembers,
  fetchCourtMatches,
  finishCourtMatch,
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

  const refresh = useCallback(async () => {
    if (!enabled || !event) {
      setMeeting(null);
      setMatches([]);
      setApprovedMembers([]);
      setLoading(false);
      setRealtimeStatus("off");
      return null;
    }
    const requestId = ++loadId.current;
    setLoading(true);
    setErrorMessage("");
    try {
      const resolvedMeeting = await resolveSupabaseMeeting(event);
      if (requestId !== loadId.current) return null;
      setMeeting(resolvedMeeting);
      if (!resolvedMeeting) {
        setMatches([]);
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
      if (requestId === loadId.current) setLoading(false);
    }
  }, [canManage, enabled, event]);

  useEffect(() => {
    let channel = null;
    let active = true;
    refresh().then((resolvedMeeting) => {
      if (!active || !resolvedMeeting) return;
      setRealtimeStatus("connecting");
      channel = subscribeToCourtMatches({
        meetingId: resolvedMeeting.id,
        onChange: (payload) => {
          if (!active) return;
          setMatches((current) => applyRealtimeChange(current, payload));
          window.clearTimeout(realtimeRefreshTimer.current);
          realtimeRefreshTimer.current = window.setTimeout(async () => {
            try {
              const rows = await fetchCourtMatches(resolvedMeeting.id);
              if (active) setMatches(rows);
            } catch {
              if (active) setRealtimeStatus("error");
            }
          }, 120);
        },
        onStatus: (status) => {
          if (!active) return;
          if (status === "SUBSCRIBED") setRealtimeStatus("connected");
          else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) setRealtimeStatus("error");
        },
      });
    });
    return () => {
      active = false;
      loadId.current += 1;
      window.clearTimeout(realtimeRefreshTimer.current);
      if (channel) removeCourtMatchesChannel(channel);
    };
  }, [refresh]);

  const createAndStart = async ({ courtNumber, playerIds, preferredRevision }) => {
    if (!meeting) return { ok: false, message: "정모의 Supabase 연결을 먼저 확인해주세요." };
    setSaving(true);
    try {
      const matchNumber = matches.reduce((max, match) => Math.max(max, Number(match.match_number) || 0), 0) + 1;
      const created = preferredRevision !== undefined
        ? await createPreferredPartnerMatch({ meetingId: meeting.id, courtNumber, playerIds, revision: preferredRevision })
        : await createCourtMatch({ meetingId: meeting.id, matchNumber, courtNumber, playerIds, status: COURT_MATCH_STATUS.playing });
      setMatches((current) => upsertMatch(current, created));
      return { ok: true, match: created };
    } catch (error) {
      const message = preferredRevision !== undefined ? partnerErrorMessage(error) : error?.code === "23505" ? "다른 운영진이 먼저 경기를 만들었어요. 최신 상태를 다시 불러와주세요." : "경기를 저장하지 못했어요. 참가자 연결과 운영진 권한을 확인해주세요.";
      return { ok: false, message };
    } finally {
      setSaving(false);
    }
  };

  const start = async (matchId) => {
    setSaving(true);
    try {
      const updated = await startCourtMatch(matchId);
      if (!updated) return { ok: false, message: "이미 시작되었거나 상태가 변경된 경기예요." };
      setMatches((current) => upsertMatch(current, updated));
      return { ok: true, match: updated };
    } catch {
      return { ok: false, message: "경기를 시작하지 못했어요. 운영진 권한을 확인해주세요." };
    } finally {
      setSaving(false);
    }
  };

  const finish = async (matchId) => {
    setSaving(true);
    try {
      const updated = await finishCourtMatch(matchId);
      if (!updated) return { ok: false, message: "이미 종료되었거나 상태가 변경된 경기예요." };
      setMatches((current) => upsertMatch(current, updated));
      return { ok: true, match: updated };
    } catch {
      return { ok: false, message: "경기를 종료하지 못했어요. 운영진 권한을 확인해주세요." };
    } finally {
      setSaving(false);
    }
  };

  const replacePlayers = async (matchId, expectedPlayerIds, playerIds) => {
    if (!canManage) return { ok: false, message: "운영진만 선수를 교체할 수 있어요." };
    setSaving(true);
    try {
      const updated = await updateCourtMatchPlayers(matchId, expectedPlayerIds, playerIds);
      if (!updated) return { ok: false, message: "다른 운영진이 먼저 경기 선수를 변경했어요. 최신 상태에서 다시 시도해주세요." };
      setMatches((current) => upsertMatch(current, updated));
      return { ok: true, match: updated };
    } catch {
      return { ok: false, message: "선수를 교체하지 못했어요. 운영진 권한과 참가자 상태를 확인해주세요." };
    } finally {
      setSaving(false);
    }
  };

  const memberMap = useMemo(() => buildMatchMemberMap(matches), [matches]);
  return { meeting, matches, approvedMembers, memberMap, loading, saving, errorMessage, realtimeStatus, refresh, createAndStart, start, finish, replacePlayers };
}

function applyRealtimeChange(current, payload) {
  if (payload.eventType === "DELETE") return current.filter((match) => match.id !== payload.old?.id);
  if (!payload.new?.id) return current;
  const previous = current.find((match) => match.id === payload.new.id) || {};
  return upsertMatch(current, { ...previous, ...payload.new });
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
