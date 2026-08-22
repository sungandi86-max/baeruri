import { useState, useEffect } from "react";
import { useLocalStorageState } from "./useLocalStorage";
import { useToast } from "./useToast";
import { LEVEL_SCORES } from "../constants/fees";
import { getGuestDisplayName } from "../utils/guest";
import { makeNext } from "../utils/drawEngine";
import { applyCompletedGameToPartnerRequests, isActivePartnerRequest } from "../utils/partnerRequests";
import { getMemberDisplayName, getRealName } from "../utils/identity";
import { getBaeruriMemberType } from "../utils/baeruriFees";
import { useCourtMatches } from "./useCourtMatches";

export function useCourt({ members, events, votes, attendance, currentMember = null, canManage = false }) {
  const showToast = useToast();
  const [selectedEventId, setSelectedEventId] = useState(events[0]?.id || "");
  const [queueByEvent, setQueueByEvent] = useLocalStorageState("funcock-queue-by-event", {});
  const [paused, setPaused] = useLocalStorageState("funcock-paused", []);
  const [queueJoinedAt, setQueueJoinedAt] = useLocalStorageState("funcock-queue-joined-at", {});
  const [recentPairs, setRecentPairs] = useLocalStorageState("funcock-recent-pairs", []);
  const [gameResults, setGameResults] = useLocalStorageState("funcock-game-results", []);
  const [partnerRequests, setPartnerRequests] = useLocalStorageState("funcock-partner-requests", []);
  const [courts, setCourts] = useLocalStorageState("funcock-courts", [
    { name: "직코", status: "대기", a: [], b: [], startedAt: null },
    { name: "1코트", status: "대기", a: [], b: [], startedAt: null },
    { name: "2코트", status: "대기", a: [], b: [], startedAt: null },
    { name: "3코트", status: "대기", a: [], b: [], startedAt: null },
  ]);
  const [manualName, setManualName] = useState("");
  const [partnerA, setPartnerA] = useState("");
  const [partnerB, setPartnerB] = useState("");
  const [partnerRequestType, setPartnerRequestType] = useState("normal");
  const [manualPlayers, setManualPlayers] = useState(["", "", "", ""]);
  const [matchType, setMatchType] = useState("여복");
  const [guestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [nowTick, setNowTick] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!events.length) {
      if (selectedEventId) setSelectedEventId("");
      return;
    }
    if (!events.some((event) => String(event.id) === String(selectedEventId))) setSelectedEventId(events[0].id);
  }, [events, selectedEventId]);

  const courtNames = ["직코", "1코트", "2코트", "3코트"];
  const normalizeCourt = (court, index) => {
    if (Array.isArray(court)) {
      return {
        name: courtNames[index] || `${index + 1}코트`,
        status: court.length > 0 ? "경기중" : "대기",
        a: court.slice(0, 2),
        b: court.slice(2, 4),
        startedAt: null,
      };
    }
    return {
      name: court?.name || courtNames[index] || `${index + 1}코트`,
      status: court?.status || "대기",
      a: Array.isArray(court?.a) ? court.a : [],
      b: Array.isArray(court?.b) ? court.b : [],
      startedAt: court?.startedAt || null,
      gameId: court?.gameId || null,
    };
  };
  const safeCourts = courts.map(normalizeCourt);

  const selectedEvent = events.find((event) => String(event.id) === String(selectedEventId)) || events[0];
  const supabaseMode = Boolean(currentMember?.supabaseMember);
  const supabaseCourt = useCourtMatches({ event: selectedEvent, enabled: supabaseMode, canManage });
  const safePartnerRequests = Array.isArray(partnerRequests) ? partnerRequests : [];
  const manualQueueMembers = members.filter((member) => member.status !== "탈퇴" && getRealName(member) && (getBaeruriMemberType(member) !== "게스트" || votes?.[selectedEvent?.id]?.[member.id] === "참석"));
  useEffect(() => {
    if (!selectedEvent) return;
    setMatchType(selectedEvent.matchType === "혼복데이" ? "혼복" : "여복");
  }, [selectedEvent?.id, selectedEvent?.matchType]);
  const queue = queueByEvent[selectedEvent?.id] || [];
  const courtCount = Math.min(Math.max(Number(selectedEvent?.courtCount) || 3, 1), 6);
  const sourceCourts = supabaseMode ? buildSupabaseCourts(supabaseCourt.matches, courtCount) : safeCourts;
  const meetingCourts = sourceCourts.filter((court) => court.name !== "직코");
  const activeCourts = meetingCourts.slice(0, courtCount);
  const activeQueue = queue.filter((name) => !paused.includes(name));
  const currentCourtPlayers = activeCourts.flatMap((court) => [...(court.a || []), ...(court.b || [])]);
  const scores = LEVEL_SCORES;

  useEffect(() => {
    if (supabaseMode) return;
    setCourts((current) => {
      const normalized = current.map(normalizeCourt);
      const existingMeetingCourts = normalized.filter((court) => court.name !== "직코");
      if (existingMeetingCourts.length >= courtCount) return current;
      const additions = Array.from({ length: courtCount - existingMeetingCourts.length }, (_, index) => ({
        name: `${existingMeetingCourts.length + index + 1}코트`,
        status: "대기",
        a: [],
        b: [],
        startedAt: null,
      }));
      return [...current, ...additions];
    });
  }, [courtCount, supabaseMode, setCourts]);

  const setQueue = (next) => {
    if (!selectedEvent?.id) return;
    setQueueByEvent((prev) => {
      const current = prev[selectedEvent?.id] || [];
      const resolved = typeof next === "function" ? next(current) : next;
      return { ...prev, [selectedEvent?.id]: resolved };
    });
  };

  const findMember = (identity) => members.find((member) => String(member.id) === String(identity) || member.name === identity || member.nick === identity);
  const displayName = (name) => {
    const member = findMember(name);
    const matchMember = supabaseCourt.memberMap.get(String(name));
    return member ? getMemberDisplayName(member) : matchMember?.name || getGuestDisplayName(name, guestDetails);
  };

  const findGuest = (name) => {
    const key = String(name);
    if (key.startsWith("guest-")) return guestDetails[key];
    if (key.startsWith("게스트:")) return guestDetails[key] || Object.values(guestDetails).find((item) => item?.name === key.replace("게스트:", ""));
    return null;
  };
  const getScore = (name) => {
    const guest = findGuest(name);
    if (guest) return scores[guest.level] || 2;
    const member = findMember(name);
    return scores[member?.level] || 3;
  };
  const getGender = (name) => {
    const guest = findGuest(name);
    if (guest) return guest.gender || "게스트";
    const member = findMember(name);
    return member?.gender || "";
  };
  const teamScore = (team) => team.reduce((sum, name) => sum + getScore(name), 0);
  const displayTeam = (team) => team.map(displayName).join(" + ");
  const formatElapsed = (startedAt) => {
    if (!startedAt) return "대기 중";
    const totalSeconds = Math.max(Math.floor((nowTick - startedAt) / 1000), 0);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")} 진행중`;
  };
  const getWaitMinutes = (name) => {
    const joinedAt = queueJoinedAt[name];
    if (!joinedAt) return 0;
    return Math.max(Math.floor((nowTick - joinedAt) / 60000), 0);
  };

  const markQueueJoined = (names) => {
    setQueueJoinedAt((prev) => {
      const next = { ...prev };
      names.forEach((name) => {
        if (!next[name]) next[name] = Date.now();
      });
      Object.keys(next).forEach((name) => {
        const inNewNames = names.includes(name);
        const inQueue = Object.values(queueByEvent).some((list) => Array.isArray(list) && list.includes(name));
        const inCourt = activeCourts.some((court) => [...(court.a || []), ...(court.b || [])].includes(name));
        if (!inNewNames && !inQueue && !inCourt) delete next[name];
      });
      return next;
    });
  };

  const clearQueueJoined = (names) => {
    setQueueJoinedAt((prev) => {
      const next = { ...prev };
      names.forEach((name) => delete next[name]);
      return next;
    });
  };

  const eventPartnerRequests = safePartnerRequests.filter((request) => isActivePartnerRequest(request) && (!request.eventId || String(request.eventId) === String(selectedEvent?.id)));
  const recommendedNext = makeNext({
    activeQueue,
    activeCourts,
    recentPairs,
    gameResults,
    partnerRequests: eventPartnerRequests,
    selectedEventId: selectedEvent?.id,
    members,
    guestDetails,
    queueJoinedAt,
    nowTick,
    matchType,
    supportBeginner: false,
    levelScores: scores,
  });
  const waitingMatch = supabaseMode ? supabaseCourt.matches.find((match) => match.status === "waiting") : null;
  const next = waitingMatch ? toCourtRecommendation(waitingMatch) : supabaseMode && !canManage ? null : recommendedNext;
  const nextHasUnknownGuestGender = next ? [...next.a, ...next.b].some((name) => getGender(name) === "게스트") : false;

  const syncFromAttendance = () => {
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    const attendanceNames = Object.entries(attendance)
      .filter(([key, status]) => key.startsWith(`${selectedEvent?.id}-`) && status === "출석")
      .map(([key]) => {
        const memberId = key.split("-").slice(1).join("-");
        const member = members.find((m) => String(m.id) === String(memberId));
        return member && getRealName(member) ? String(member.id) : null;
      }).filter(Boolean);

    const voteNames = Object.entries(votes?.[selectedEvent?.id] || {})
      .filter(([id, type]) => type === "참석" && !["취소", "노쇼"].includes(attendance[`${selectedEvent?.id}-${id}`]))
      .map(([id]) => {
        const member = members.find((m) => String(m.id) === String(id));
        return member && getRealName(member) ? String(member.id) : null;
      }).filter(Boolean);

    const activeCourtPlayers = activeCourts.flatMap((court) => [...(court.a || []), ...(court.b || [])]);
    const isLegacyGuestIdentity = (identity) => {
      const key = String(identity);
      const explicitlyRemoved = votes?.[selectedEvent.id]?.[key] === "불참" || ["취소", "노쇼"].includes(attendance[`${selectedEvent.id}-${key}`]);
      return !explicitlyRemoved && !members.some((member) => String(member.id) === key) && (key.startsWith("guest-") || key.startsWith("게스트:") || Boolean(guestDetails[key]));
    };
    const preservedLegacyNames = [...queue, ...activeCourtPlayers].filter(isLegacyGuestIdentity);
    const sourceNames = [...attendanceNames, ...voteNames, ...preservedLegacyNames];
    const names = sourceNames.filter((name, index, arr) => arr.indexOf(name) === index);

    if (names.length === 0) {
      return showToast("참석 또는 출석 처리된 회원/게스트가 없습니다", "amber");
    }

    const queueOnlyNames = names.filter((name) => !activeCourtPlayers.includes(name));

    setQueue(queueOnlyNames);
    markQueueJoined(queueOnlyNames);
    setPaused((prev) => prev.filter((name) => queueOnlyNames.includes(name)));
    setCourts((prev) =>
      prev.map((court) => {
        const nextA = (court.a || []).filter((player) => names.includes(player));
        const nextB = (court.b || []).filter((player) => names.includes(player));
        const stillPlaying = nextA.length + nextB.length > 0;
        return {
          ...court,
          a: nextA,
          b: nextB,
          status: stillPlaying ? court.status : "대기",
          startedAt: stillPlaying ? court.startedAt : null,
        };
      })
    );

    const removedPlayers = activeCourtPlayers.filter((player) => !names.includes(player));
    if (removedPlayers.length > 0) {
      showToast(`출석 취소된 ${removedPlayers.length}명이 코트/대기열에서 정리되었습니다`, "amber");
    } else {
      showToast("현장 출석과 참석 확정 기준으로 대기열을 동기화했습니다", "green");
    }
  };

  const addQueue = () => {
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    const member = members.find((item) => item.status !== "탈퇴" && String(item.id) === String(manualName));
    if (!member || !getRealName(member)) return showToast("가입 승인된 실명 회원을 선택해주세요", "amber");
    if (getBaeruriMemberType(member) === "게스트" && votes?.[selectedEvent?.id]?.[member.id] !== "참석") return showToast("이 정모에 참가 확정된 게스트 회원만 추가할 수 있습니다", "amber");
    const name = String(member.id);
    const activeCourtPlayers = activeCourts.flatMap((court) => [...(court.a || []), ...(court.b || [])]);

    if (queue.includes(name) || activeCourtPlayers.includes(name)) return showToast("이미 대기열 또는 코트에 있습니다", "amber");

    setQueue((prev) => [...prev, name]);
    markQueueJoined([name]);
    setManualName("");
    showToast(`${displayName(name)} 추가 완료`, "green");
  };

  const moveQueue = (name, direction) => {
    setQueue((prev) => {
      const index = prev.indexOf(name);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= prev.length) return prev;
      const nextQueue = [...prev];
      [nextQueue[index], nextQueue[target]] = [nextQueue[target], nextQueue[index]];
      return nextQueue;
    });
  };

  const startManualGame = async () => {
    if (!canManage) return showToast("운영진만 자유대진을 시작할 수 있어요", "amber");
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    const players = manualPlayers.filter(Boolean);
    if (players.length !== 4 || new Set(players).size !== 4) return showToast("서로 다른 선수 4명을 선택해주세요", "amber");
    if (players.some((player) => !activeQueue.includes(player))) return showToast("현재 대기 중인 선수만 자유대진에 배정할 수 있어요", "amber");
    if (players.some((player) => currentCourtPlayers.includes(player))) return showToast("이미 경기 중인 선수는 자유대진에 배정할 수 없어요", "amber");
    const openCourt = activeCourts.find((court) => court.status !== "경기중");
    if (!openCourt) return showToast("비어 있는 코트가 없습니다", "amber");
    let startedAt = Date.now();
    let gameId = `${selectedEvent.id}-${openCourt.name}-${startedAt}`;
    if (supabaseMode) {
      if (!canManage) return;
      const playerIds = players.map(resolveSupabaseMemberId);
      if (playerIds.some((id) => !id)) return showToast("Supabase 회원 ID가 연결되지 않은 참가자가 있어 경기를 만들 수 없습니다", "amber");
      const result = await supabaseCourt.createAndStart({ courtNumber: parseCourtNumber(openCourt.name), playerIds });
      if (!result.ok) return showToast(result.message, "amber");
      gameId = result.match.id;
      startedAt = result.match.started_at ? new Date(result.match.started_at).getTime() : startedAt;
    }
    setCourts((prev) => prev.map((court) => court.name === openCourt.name ? { ...court, status: "경기중", a: players.slice(0, 2), b: players.slice(2, 4), startedAt, gameId } : court));
    setQueue((prev) => prev.filter((name) => !players.includes(name)));
    clearQueueJoined(players);
    setManualPlayers(["", "", "", ""]);
    showToast(`${openCourt.name} 자유대진을 시작했어요`, "green");
  };

  const replaceCourtPlayer = async (courtName, currentPlayer, replacementPlayer) => {
    if (!canManage) return showToast("운영진만 선수를 교체할 수 있어요", "amber");
    if (!replacementPlayer || currentPlayer === replacementPlayer) return;
    const court = activeCourts.find((item) => item.name === courtName);
    if (!court || court.status !== "경기중" || !activeQueue.includes(replacementPlayer)) return showToast("현재 대기 중인 선수만 교체할 수 있어요", "amber");
    const nextA = court.a.map((player) => player === currentPlayer ? replacementPlayer : player);
    const nextB = court.b.map((player) => player === currentPlayer ? replacementPlayer : player);
    if (supabaseMode) {
      const playerIds = [...nextA, ...nextB].map(resolveSupabaseMemberId);
      if (playerIds.some((id) => !id)) return showToast("Supabase 회원 ID 연결을 확인해주세요", "amber");
      const result = await supabaseCourt.replacePlayers(court.gameId, [...court.a, ...court.b], playerIds);
      if (!result.ok) return showToast(result.message, "amber");
    }
    setCourts((prev) => prev.map((item) => item.name === courtName ? { ...item, a: nextA, b: nextB } : item));
    setQueue((prev) => [currentPlayer, ...prev.filter((player) => player !== replacementPlayer && player !== currentPlayer)]);
    markQueueJoined([currentPlayer]);
    clearQueueJoined([replacementPlayer]);
    showToast(`${displayName(currentPlayer)} → ${displayName(replacementPlayer)} 교체 완료`, "green");
  };

  const startGame = async () => {
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    if (!next) return showToast("대기열에 4명 이상 필요합니다", "amber");
    if (next.court === "대기") return showToast("비어 있는 코트가 없습니다", "amber");
    if (next.matchId && activeCourts.some((court) => court.name === next.court && court.status === "경기중")) return showToast("해당 코트의 현재 경기를 먼저 종료해주세요", "amber");
    const players = [...next.a, ...next.b];
    let startedAt = Date.now();
    let gameId = `${selectedEvent.id}-${next.court}-${startedAt}`;
    if (supabaseMode) {
      if (!canManage) return;
      let result;
      if (next.matchId) {
        result = await supabaseCourt.start(next.matchId);
      } else {
        const playerIds = players.map(resolveSupabaseMemberId);
        if (playerIds.some((id) => !id)) return showToast("Supabase 회원 ID가 연결되지 않은 참가자가 있어 경기를 만들 수 없습니다", "amber");
        result = await supabaseCourt.createAndStart({ courtNumber: parseCourtNumber(next.court), playerIds });
      }
      if (!result.ok) return showToast(result.message, "amber");
      gameId = result.match.id;
      startedAt = result.match.started_at ? new Date(result.match.started_at).getTime() : startedAt;
    }
    setCourts((prev) => prev.map((court) => court.name === next.court ? { ...court, status: "경기중", a: next.a, b: next.b, startedAt, gameId } : court));
    setQueue((prev) => prev.filter((name) => !players.includes(name)));
    clearQueueJoined(players);
    setPartnerRequests((prev) => (Array.isArray(prev) ? prev : []).filter((request) => {
      if (!request || typeof request !== "object") return true;
      const belongsToEvent = !request.eventId || String(request.eventId) === String(selectedEvent.id);
      const usedSameTeam = (next.a.includes(request.a) && next.a.includes(request.b)) || (next.b.includes(request.a) && next.b.includes(request.b));
      const isNormalRequest = !request.type || request.type === "normal";
      return !(belongsToEvent && usedSameTeam && isNormalRequest);
    }));
    showToast(`${next.court} 경기를 시작했어요`, "green");
  };

  const endGame = async (courtName, winner = "무기록") => {
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    const court = (supabaseMode ? activeCourts : safeCourts).find((item) => item.name === courtName);
    if (!court || court.status !== "경기중") return;
    const pairKey = (team) => [...team].sort().join("+");
    const gameId = court.gameId || `${selectedEvent.id}-${courtName}-${court.startedAt || Date.now()}`;
    if (supabaseMode) {
      if (!canManage) return;
      const result = await supabaseCourt.finish(gameId);
      if (!result.ok) return showToast(result.message, "amber");
    }
    const completedGame = { id: gameId, eventId: selectedEvent?.id, eventTitle: selectedEvent?.title, court: courtName, matchType, a: court.a, b: court.b, winner, endedAt: new Date().toLocaleString("ko-KR") };
    const completedPairKeys = [pairKey(court.a), pairKey(court.b)];
    setRecentPairs((prev) => [...completedPairKeys, ...prev.filter((key) => !completedPairKeys.includes(key))].slice(0, 10));
    setGameResults((prev) => [completedGame, ...prev.filter((game) => String(game.id) !== String(gameId))].slice(0, 50));
    setPartnerRequests((prev) => applyCompletedGameToPartnerRequests(prev, { eventId: selectedEvent.id, game: completedGame }));
    setQueue((prev) => [...prev, ...[...court.a, ...court.b].filter((player) => !prev.includes(player))]);
    markQueueJoined([...court.a, ...court.b]);
    setCourts((prev) => prev.map((item) => item.name === courtName ? { ...item, status: "대기", a: [], b: [], startedAt: null, gameId: null } : item));
    showToast(`${courtName} 경기 종료 · ${winner}`, "amber");
  };

  const resolveSupabaseMemberId = (identity) => {
    const member = findMember(identity);
    const directId = member?.supabaseMember?.id;
    if (isUuid(directId)) return String(directId);
    const identityId = String(member?.id || identity);
    if (isUuid(identityId) && supabaseCourt.approvedMembers.some((item) => String(item.id) === identityId)) return identityId;
    const realName = getRealName(member) || findGuest(identity)?.name || "";
    const nameMatches = supabaseCourt.approvedMembers.filter((item) => item.name?.trim() === realName.trim());
    return nameMatches.length === 1 ? String(nameMatches[0].id) : null;
  };

  const removeQueue = (name) => {
    setQueue((prev) => prev.filter((item) => item !== name));
    clearQueueJoined([name]);
    setPaused((prev) => prev.filter((item) => item !== name));
    setCourts((prev) =>
      prev.map((court) => {
        const nextA = (court.a || []).filter((player) => player !== name);
        const nextB = (court.b || []).filter((player) => player !== name);
        const stillPlaying = nextA.length + nextB.length > 0;
        return {
          ...court,
          a: nextA,
          b: nextB,
          status: stillPlaying ? court.status : "대기",
          startedAt: stillPlaying ? court.startedAt : null,
        };
      })
    );
  };

  const deleteGameResult = (id) => {
    setGameResults((prev) => prev.filter((game) => game.id !== id));
    showToast("경기 기록을 삭제했습니다", "amber");
  };

  const addPartnerRequest = () => {
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    if (!partnerA || !partnerB) return showToast("파트너 요청할 두 명을 선택해주세요", "amber");
    if (partnerA === partnerB) return showToast("같은 사람은 선택할 수 없습니다", "amber");
    const exists = safePartnerRequests.some((request) => isActivePartnerRequest(request) && (!request.eventId || String(request.eventId) === String(selectedEvent.id)) && [request.a, request.b].sort().join("+") === [partnerA, partnerB].sort().join("+"));
    if (exists) return showToast("이미 등록된 파트너 요청입니다", "amber");
    setPartnerRequests((prev) => [{ id: Date.now(), eventId: selectedEvent?.id, a: partnerA, b: partnerB, type: partnerRequestType, targetGames: partnerRequestType === "tournament_practice" ? 3 : 1, completedGames: 0, ...(partnerRequestType === "tournament_practice" ? { status: "active", completedGameIds: [] } : {}), createdAt: new Date().toLocaleString("ko-KR") }, ...(Array.isArray(prev) ? prev : [])]);
    setPartnerA("");
    setPartnerB("");
    setPartnerRequestType("normal");
    showToast(partnerRequestType === "tournament_practice" ? "대회 대비 파트너 조합을 등록했어요" : "파트너 요청을 등록했어요", "green");
  };

  const removePartnerRequest = (id) => {
    setPartnerRequests((prev) => (Array.isArray(prev) ? prev : []).filter((request) => !request || typeof request !== "object" || request.id !== id));
    showToast("파트너 요청을 삭제했습니다", "amber");
  };

  return {
    selectedEventId, setSelectedEventId,
    manualName, setManualName,
    partnerA, setPartnerA,
    partnerB, setPartnerB,
    partnerRequestType, setPartnerRequestType,
    manualPlayers, setManualPlayers,
    matchType, setMatchType,
    queue, setQueue,
    activeQueue,
    paused, setPaused,
    safeCourts,
    activeCourts,
    currentCourtPlayers,
    next,
    nextHasUnknownGuestGender,
    gameResults,
    partnerRequests: eventPartnerRequests,
    selectedEvent,
    manualQueueMembers,
    displayName,
    displayTeam,
    getGender,
    getScore,
    getWaitMinutes,
    teamScore,
    formatElapsed,
    syncFromAttendance,
    addQueue,
    moveQueue,
    startGame,
    startManualGame,
    endGame,
    replaceCourtPlayer,
    removeQueue,
    deleteGameResult,
    addPartnerRequest,
    removePartnerRequest,
    supabaseMode,
    courtLoading: supabaseCourt.loading,
    courtSaving: supabaseCourt.saving,
    courtErrorMessage: supabaseCourt.errorMessage,
    realtimeStatus: supabaseCourt.realtimeStatus,
    hasCourtMatches: supabaseCourt.matches.some((match) => ["waiting", "playing"].includes(match.status)),
  };
}

function buildSupabaseCourts(matches, courtCount) {
  const playing = matches.filter((match) => match.status === "playing");
  return Array.from({ length: courtCount }, (_, index) => {
    const courtNumber = index + 1;
    const match = playing.find((item) => Number(item.court_number) === courtNumber);
    if (!match) return { name: `${courtNumber}코트`, status: "대기", a: [], b: [], startedAt: null, gameId: null };
    return {
      name: `${courtNumber}코트`,
      status: "경기중",
      a: [match.player1_member_id, match.player2_member_id].filter(Boolean),
      b: [match.player3_member_id, match.player4_member_id].filter(Boolean),
      startedAt: match.started_at ? new Date(match.started_at).getTime() : null,
      gameId: match.id,
    };
  });
}

function toCourtRecommendation(match) {
  return {
    matchId: match.id,
    court: `${match.court_number}코트`,
    a: [match.player1_member_id, match.player2_member_id].filter(Boolean),
    b: [match.player3_member_id, match.player4_member_id].filter(Boolean),
  };
}

function parseCourtNumber(courtName) {
  const courtNumber = Number.parseInt(String(courtName), 10);
  return Number.isFinite(courtNumber) && courtNumber > 0 ? courtNumber : 1;
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
}
