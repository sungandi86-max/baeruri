import { applyMeetingParticipantLevels, retainQueuedRecommendation } from "../utils/meetingParticipantLevel";
import { useMeetingAttendance } from "./useMeetingAttendance";
import { useEffect, useRef } from "react";
import { LEVEL_SCORES } from "../constants/fees";
import { resolveCanonicalQueueMemberId } from "../services/courtWaitQueue";
import { getBaeruriMemberType } from "../utils/baeruriFees";
import { useParticipation } from './useParticipation';
import { eligibleParticipantIds, availableParticipantQueue } from '../utils/participation';
import { useMeetingPartners } from "./useMeetingPartners";
import { planPreferredPartners } from "../utils/preferredPartners";
import { isAttendingPlayer } from "../utils/drawSafety";
import { makeNext } from "../utils/drawEngine";
import { getGuestDisplayName } from "../utils/guest";
import { getMemberDisplayName, getRealName } from "../utils/identity";
import { isActivePartnerRequest } from "../utils/partnerRequests";
import { buildSupabaseCourts, combineRealtimeStatus, normalizeCourt, resolveCourtQueueRows, selectActiveCourts, resolveExternalCourtEventId, toCourtRecommendation } from "./court/courtModel";
import { createGameActions } from "./court/createGameActions";
import { createQueueActions } from "./court/createQueueActions";
import { createRecordActions } from "./court/createRecordActions";
import { useCourtState } from "./court/useCourtState";
import { useCourtMatches } from "./useCourtMatches";
import { useCourtWaitQueue } from "./useCourtWaitQueue";
import { useToast } from "./useToast";

export { resolveExternalCourtEventId } from "./court/courtModel";

export function useCourt({ members, events, votes, attendance, currentMember = null, canManage = false, eventId = "", onEventChange = null }) {
  const showToast = useToast();
  const latest = useRef(null);
  const queuedRecommendation = useRef(null);
  const state = useCourtState(eventId || events[0]?.id || "");
  const externalEventId = useRef(eventId);
  const selectedEvent = events.find((event) => String(event.id) === String(state.selectedEventId)) || events[0];
  const supabaseMode = Boolean(currentMember?.supabaseMember);
  const meetingAttendance = useMeetingAttendance({ enabled: supabaseMode, events: selectedEvent ? [selectedEvent] : [] });
  const participantLevels = new Map(meetingAttendance.rows.filter((row) => String(row.meeting_id) === String(selectedEvent?.id))
    .map((row) => [String(row.member_id), row.participant_level]));
  members = applyMeetingParticipantLevels(members, meetingAttendance.rows, selectedEvent?.id);
  const supabaseCourt = useCourtMatches({ event: selectedEvent, enabled: supabaseMode, canManage });
  const participation = useParticipation({ meetingId: supabaseCourt.meeting?.id, enabled: supabaseMode });
  const preferredContext = useMeetingPartners({ meetingId: supabaseCourt.meeting?.id, enabled: supabaseMode && canManage });
  const supabaseQueue = useCourtWaitQueue({ meetingId: supabaseCourt.meeting?.id, enabled: supabaseMode, canManage });

  useEffect(() => {
    const timer = window.setInterval(() => state.setNowTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (externalEventId.current === eventId) return;
    externalEventId.current = eventId;
    state.setSelectedEventId(resolveExternalCourtEventId(eventId, events));
  }, [eventId]);
  useEffect(() => {
    if (!events.length) {
      if (state.selectedEventId && !eventId) state.setSelectedEventId("");
      return;
    }
    if (!events.some((event) => String(event.id) === String(state.selectedEventId))) {
      const externalEvent = events.find((event) => String(event.id) === String(eventId));
      const nextId = externalEvent?.id || events[0].id;
      state.setSelectedEventId(nextId);
      if (onEventChange && String(nextId) !== String(eventId)) onEventChange(nextId);
    }
  }, [eventId, events, state.selectedEventId]);
  useEffect(() => {
    if (selectedEvent) state.setMatchType(selectedEvent.matchType === "혼복데이" ? "혼복" : "여복");
  }, [selectedEvent?.id, selectedEvent?.matchType]);

  const safeCourts = state.courts.map(normalizeCourt);
  const safePartnerRequests = Array.isArray(state.partnerRequests) ? state.partnerRequests : [];
  const legacyQueue = state.queueByEvent[selectedEvent?.id] || [];
  const queue = resolveCourtQueueRows({
    supabaseMode,
    source: supabaseQueue.source,
    remoteRows: supabaseQueue.rows.map((row) => row.member_id),
    legacyRows: legacyQueue,
  });
  const paused = resolveCourtQueueRows({
    supabaseMode,
    source: supabaseQueue.source,
    remoteRows: supabaseQueue.rows.filter((row) => row.status === "paused").map((row) => row.member_id),
    legacyRows: state.legacyPaused,
  });
  const courtCount = Math.min(Math.max(Number(selectedEvent?.courtCount) || 2, 1), 3);
  const sourceCourts = supabaseMode ? buildSupabaseCourts(supabaseCourt.matches, courtCount) : safeCourts;
  const activeCourts = selectActiveCourts(sourceCourts, courtCount);
  const eligibleIds = participation.ready && participation.realtime === 'connected' ? eligibleParticipantIds(participation.rows) : [];
  const activeQueue = queue.filter((name) => !paused.includes(name) && (!supabaseMode || (supabaseQueue.source === "remote" && eligibleIds.includes(name))));
  const currentCourtPlayers = activeCourts.flatMap((court) => [...(court.a || []), ...(court.b || [])]);

  useEffect(() => {
    if (supabaseMode) return;
    state.setCourts((current) => {
      const normalized = current.map(normalizeCourt);
      const meetingCourts = normalized.filter((court) => court.name !== "직코");
      if (meetingCourts.length >= courtCount) return current;
      const additions = Array.from({ length: courtCount - meetingCourts.length }, (_, index) => ({
        name: `${meetingCourts.length + index + 1}코트`, status: "대기", a: [], b: [], startedAt: null,
      }));
      return [...current, ...additions];
    });
  }, [courtCount, supabaseMode, state.setCourts]);

  const setQueue = (next) => {
    if (!selectedEvent?.id) return;
    const resolved = typeof next === "function" ? next(latest.current.queue) : next;
    latest.current = { ...latest.current, queue: resolved, activeQueue: resolved.filter((id) => !paused.includes(id)) };
    state.setQueueByEvent((byEvent) => ({ ...byEvent, [selectedEvent.id]: resolved }));
  };
  const setLocalCourts = (next) => {
    const resolved = typeof next === "function" ? next(latest.current.safeCourts) : next;
    const visible = selectActiveCourts(resolved, courtCount);
    latest.current = { ...latest.current, safeCourts: resolved, activeCourts: visible, currentCourtPlayers: visible.filter((court) => court.status === "경기중").flatMap((court) => [...court.a, ...court.b]) };
    state.setCourts(resolved);
  };
  const findMember = (identity) => members.find((member) => String(member.id) === String(identity) || member.name === identity || member.nick === identity);
  const findGuest = (identity) => {
    const key = String(identity);
    if (key.startsWith("guest-")) return state.guestDetails[key];
    if (key.startsWith("게스트:")) return state.guestDetails[key] || Object.values(state.guestDetails).find((item) => item?.name === key.replace("게스트:", ""));
    return null;
  };
  const findQueueMember = (identity) => supabaseQueue.rows.find((row) => row.member_id === String(identity));
  const displayName = (identity) => {
    const member = findMember(identity);
    return member ? getMemberDisplayName(member) : supabaseCourt.memberMap.get(String(identity))?.name || findQueueMember(identity)?.member_name || getGuestDisplayName(identity, state.guestDetails);
  };
  const getScore = (identity) => {
    const guest = findGuest(identity);
    if (guest) return LEVEL_SCORES[guest.level] || 2;
    return LEVEL_SCORES[getLevel(identity)] || 3;
  };
  const getGender = (identity) => {
    const guest = findGuest(identity);
    return guest ? guest.gender || "게스트" : findMember(identity)?.gender || "";
  };
  const getAgeGroup = (identity) => {
    const id = String(typeof identity === "object" ? identity?.id || identity?.member_id || "" : identity);
    // The public member directory may not include birth_year. Prefer a populated
    // year from the authenticated court roster rather than stopping at a partial record.
    const candidates = [
      supabaseCourt.memberMap.get(id),
      supabaseCourt.approvedMembers.find((item) => String(item.id) === id),
      findMember(id),
      typeof identity === "object" ? identity : null,
    ];
    const currentYear = new Date().getFullYear();
    for (const member of candidates) {
      if (!member) continue;
      if (member.guest_age_group || member.guestAgeGroup) return member.guest_age_group || member.guestAgeGroup;
      const year = Number(member.birth_year || String(member.birth_date || "").slice(0, 4));
      if (Number.isInteger(year) && year >= 1900 && year <= currentYear)
        return `${Math.floor((currentYear - year) / 10) * 10}대`;
    }
    return "";
  };
  const getLevel = (identity) => {
    const member = findMember(identity);
    const guest = findGuest(identity);
    return participantLevels.get(String(identity)) || findQueueMember(identity)?.member_level || member?.level || guest?.level || supabaseCourt.memberMap.get(String(identity))?.level || "";
  };
  const displayPlayerWithLevel = (identity) => {
    const level = getLevel(identity);
    const age = String(getAgeGroup(identity) || "").replace("대", "");
    return level || age ? `${displayName(identity)} ${age}${level}` : displayName(identity);
  };
  const displayTeam = (team) => team.map(displayPlayerWithLevel).join(" + ");
  const teamScore = (team) => team.reduce((sum, identity) => sum + getScore(identity), 0);
  const formatElapsed = (startedAt) => {
    if (!startedAt) return "대기 중";
    const totalSeconds = Math.max(Math.floor((state.nowTick - startedAt) / 1000), 0);
    return `${String(Math.floor(totalSeconds / 60)).padStart(2, "0")}:${String(totalSeconds % 60).padStart(2, "0")} 진행중`;
  };
  const getWaitMinutes = (identity) => {
    const remoteJoinedAt = findQueueMember(identity)?.joined_at;
    const joinedAt = supabaseQueue.source === "remote" && remoteJoinedAt ? new Date(remoteJoinedAt).getTime() : state.queueJoinedAt[identity];
    return joinedAt ? Math.max(Math.floor((state.nowTick - joinedAt) / 60000), 0) : 0;
  };
  const markQueueJoined = (names) => state.setQueueJoinedAt((current) => {
    const nextJoinedAt = { ...current };
    names.forEach((name) => { if (!nextJoinedAt[name]) nextJoinedAt[name] = Date.now(); });
    Object.keys(nextJoinedAt).forEach((name) => {
      const inQueue = Object.values(state.queueByEvent).some((list) => Array.isArray(list) && list.includes(name));
      const inCourt = activeCourts.some((court) => [...(court.a || []), ...(court.b || [])].includes(name));
      if (!names.includes(name) && !inQueue && !inCourt) delete nextJoinedAt[name];
    });
    return nextJoinedAt;
  });
  const clearQueueJoined = (names) => state.setQueueJoinedAt((current) => {
    const nextJoinedAt = { ...current };
    names.forEach((name) => delete nextJoinedAt[name]);
    return nextJoinedAt;
  });
  const eventPartnerRequests = safePartnerRequests.filter((request) => isActivePartnerRequest(request) && (!request.eventId || String(request.eventId) === String(selectedEvent?.id)));
  const preferredPlan = planPreferredPartners({
    requests: preferredContext.requests, matches: supabaseCourt.matches, meetingId: selectedEvent?.id,
    eligibleIds: eligibleIds,
    activeQueue: availableParticipantQueue(participation.rows, activeQueue, supabaseCourt.matches),
  });
  const recommendationQueue = supabaseMode ? (meetingAttendance.loading || meetingAttendance.errorMessage ? [] : availableParticipantQueue(participation.rows, activeQueue, supabaseCourt.matches)) : activeQueue;
  const recommendedNext = makeNext({ activeQueue: recommendationQueue, activeCourts, recentPairs: state.recentPairs, gameResults: state.gameResults, partnerRequests: [...preferredPlan.requests, ...eventPartnerRequests], forbiddenPartnerPairs: preferredPlan.forbiddenPairs, selectedEventId: selectedEvent?.id, members, guestDetails: state.guestDetails, queueJoinedAt: state.queueJoinedAt, nowTick: state.nowTick, matchType: state.matchType, supportBeginner: false, levelScores: LEVEL_SCORES });
  const waitingMatch = supabaseMode ? supabaseCourt.matches.find((match) => match.status === "waiting") : null;
  const recommendationScope = JSON.stringify([selectedEvent?.id, state.matchType, preferredContext.revision,
    members.map((member) => [member.id, member.level]), eventPartnerRequests]);
  const stableRecommendation = retainQueuedRecommendation(queuedRecommendation.current, recommendedNext,
    recommendationQueue, recommendationScope, activeCourts);
  queuedRecommendation.current = { scope: recommendationScope, match: stableRecommendation };
  const next = waitingMatch ? toCourtRecommendation(waitingMatch) : supabaseMode && !canManage ? null : stableRecommendation;
  const nextHasUnknownGuestGender = next ? [...next.a, ...next.b].some((name) => getGender(name) === "게스트") : false;
  const resolveMemberId = (identity) => resolveCanonicalQueueMemberId({ identity, members, approvedMembers: supabaseCourt.approvedMembers });
  const queueWritable = !supabaseMode || (canManage && supabaseQueue.source === "remote");

  const isParticipantEligible = (id) => supabaseMode
    ? eligibleIds.includes(id)
    : isAttendingPlayer(id, { members, guestDetails: state.guestDetails, eventId: selectedEvent?.id, votes, attendance, queue: [...latest.current.queue, ...latest.current.currentCourtPlayers] });
  latest.current = { votes, attendance, members, guestDetails: state.guestDetails, canManage, selectedEvent, queue, activeQueue, safeCourts, activeCourts, currentCourtPlayers, isParticipantEligible };
  const getCurrentState = () => latest.current;

  const queueActions = createQueueActions({ getCurrentState, safeCourts, activeCourts, attendance, clearQueueJoined, displayName, guestDetails: state.guestDetails, legacyPaused: state.legacyPaused, manualName: state.manualName, markQueueJoined, members, paused, queue, resolveMemberId, selectedEvent, setCourts: supabaseMode ? state.setCourts : setLocalCourts, setLegacyPaused: state.setLegacyPaused, setManualName: state.setManualName, setQueue, showToast, supabaseMode, supabaseQueue, votes });
  const gameActions = createGameActions({ preferredContext: { ...preferredContext, ready: preferredContext.ready && participation.ready }, getCurrentState, members, guestDetails: state.guestDetails, isParticipantEligible, activeCourts, activeQueue, canManage, clearQueueJoined, currentCourtPlayers, displayName, manualPlayers: state.manualPlayers, markQueueJoined, matchType: state.matchType, next, queueWritable, resolveMemberId, safeCourts, selectedEvent, setCourts: supabaseMode ? state.setCourts : setLocalCourts, setGameResults: state.setGameResults, setManualPlayers: state.setManualPlayers, setPartnerRequests: state.setPartnerRequests, setQueue, setRecentPairs: state.setRecentPairs, showToast, supabaseCourt, supabaseMode, supabaseQueue });
  const recordActions = createRecordActions({ partnerA: state.partnerA, partnerB: state.partnerB, partnerRequestType: state.partnerRequestType, safePartnerRequests, selectedEvent, setGameResults: state.setGameResults, setPartnerA: state.setPartnerA, setPartnerB: state.setPartnerB, setPartnerRequestType: state.setPartnerRequestType, setPartnerRequests: state.setPartnerRequests, showToast });
  const manualQueueMembers = members.filter((member) => member.status !== "탈퇴" && getRealName(member) && (getBaeruriMemberType(member) !== "게스트" || votes?.[selectedEvent?.id]?.[member.id] === "참석"));

  const setSelectedEventId = (nextId) => {
    state.setSelectedEventId(nextId);
    onEventChange?.(nextId);
  };

  return {
    selectedEventId: state.selectedEventId, setSelectedEventId,
    manualName: state.manualName, setManualName: state.setManualName,
    partnerA: state.partnerA, setPartnerA: state.setPartnerA, partnerB: state.partnerB, setPartnerB: state.setPartnerB,
    partnerRequestType: state.partnerRequestType, setPartnerRequestType: state.setPartnerRequestType,
    manualPlayers: state.manualPlayers, setManualPlayers: state.setManualPlayers,
    matchType: state.matchType, setMatchType: state.setMatchType,
    queue, activeQueue, paused, safeCourts, activeCourts, currentCourtPlayers, next, nextHasUnknownGuestGender,
    preferredStatuses: preferredPlan.statuses, preferredError: preferredContext.error,
    gameResults: state.gameResults, partnerRequests: eventPartnerRequests, selectedEvent, manualQueueMembers,
    displayName, displayTeam, getLevel, getAgeGroup, getGender, getScore, getWaitMinutes, teamScore, formatElapsed,
    ...queueActions, ...gameActions, ...recordActions,
    participation, recommendationCount: recommendationQueue.length, supabaseMode, queueWritable,
    courtLoading: supabaseCourt.loading || (supabaseMode && meetingAttendance.loading) || Boolean(supabaseCourt.meeting && supabaseQueue.loading),
    courtSaving: supabaseCourt.saving || supabaseQueue.saving,
    courtErrorMessage: meetingAttendance.errorMessage || supabaseCourt.errorMessage || supabaseQueue.errorMessage || supabaseQueue.writeErrorMessage,
    retryCourtConnection: async () => {
      await supabaseCourt.refresh();
      await supabaseQueue.refresh();
      await meetingAttendance.refresh();
    },
    realtimeStatus: combineRealtimeStatus(supabaseCourt.realtimeStatus, supabaseQueue.realtimeStatus),
    hasCourtMatches: supabaseCourt.matches.some((match) => ["waiting", "playing"].includes(match.status)),
  };
}

