import { useState, useEffect } from "react";
import { useLocalStorageState } from "./useLocalStorage";
import { useToast } from "./useToast";
import { LEVEL_SCORES } from "../constants/fees";
import { getGuestDisplayName } from "../utils/guest";
import { makeNext } from "../utils/drawEngine";

export function useCourt({ members, events, votes, attendance }) {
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
  const [manualLevel, setManualLevel] = useState("D");
  const [manualGender, setManualGender] = useState("");
  const [partnerA, setPartnerA] = useState("");
  const [partnerB, setPartnerB] = useState("");
  const [partnerRequestType, setPartnerRequestType] = useState("normal");
  const [matchType, setMatchType] = useState("여복");
  const [guestDetails, setGuestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [nowTick, setNowTick] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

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
    };
  };
  const safeCourts = courts.map(normalizeCourt);

  const selectedEvent = events.find((event) => event.id === Number(selectedEventId)) || events[0];
  useEffect(() => {
    if (!selectedEvent) return;
    setMatchType(selectedEvent.matchType === "혼복데이" ? "혼복" : "여복");
  }, [selectedEvent?.id, selectedEvent?.matchType]);
  const queue = queueByEvent[selectedEvent?.id] || [];
  const meetingCourts = safeCourts.filter((court) => court.name !== "직코");
  const activeCourts = meetingCourts.slice(0, selectedEvent?.courtCount || 3);
  const activeQueue = queue.filter((name) => !paused.includes(name));
  const currentCourtPlayers = activeCourts.flatMap((court) => [...(court.a || []), ...(court.b || [])]);
  const scores = LEVEL_SCORES;

  const setQueue = (next) => {
    if (!selectedEvent?.id) return;
    setQueueByEvent((prev) => {
      const current = prev[selectedEvent?.id] || [];
      const resolved = typeof next === "function" ? next(current) : next;
      return { ...prev, [selectedEvent?.id]: resolved };
    });
  };

  const displayName = (name) => getGuestDisplayName(name, guestDetails);

  const findGuest = (name) => {
    const key = String(name);
    if (key.startsWith("guest-")) return guestDetails[key];
    if (key.startsWith("게스트:")) return guestDetails[key] || Object.values(guestDetails).find((item) => item?.name === key.replace("게스트:", ""));
    return null;
  };
  const getScore = (name) => {
    const guest = findGuest(name);
    if (guest) return scores[guest.level] || 2;
    const member = members.find((m) => m.nick === name || m.name === name);
    return scores[member?.level] || 3;
  };
  const getGender = (name) => {
    const guest = findGuest(name);
    if (guest) return guest.gender || "게스트";
    const member = members.find((m) => m.nick === name || m.name === name);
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
        const inCourt = courts.some((court) => [...(court.a || []), ...(court.b || [])].includes(name));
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

  const eventPartnerRequests = partnerRequests.filter((request) => !request.eventId || String(request.eventId) === String(selectedEvent?.id));
  const next = makeNext({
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
  const nextHasUnknownGuestGender = next ? [...next.a, ...next.b].some((name) => getGender(name) === "게스트") : false;

  const syncFromAttendance = () => {
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    const attendanceNames = Object.entries(attendance)
      .filter(([key, status]) => key.startsWith(`${selectedEvent?.id}-`) && status === "출석")
      .map(([key]) => {
        const memberId = key.split("-").slice(1).join("-");
        const member = members.find((m) => String(m.id) === String(memberId));
        return member?.nick || memberId;
      });

    const voteNames = Object.entries(votes?.[selectedEvent?.id] || {})
      .filter(([, type]) => type === "참석")
      .map(([id]) => {
        const member = members.find((m) => String(m.id) === String(id));
        return member?.nick || id;
      });

    const sourceNames = attendanceNames.length > 0 ? attendanceNames : voteNames;
    const names = sourceNames.filter((name, index, arr) => arr.indexOf(name) === index);

    if (names.length === 0) {
      return showToast("참석 또는 출석 처리된 회원/게스트가 없습니다", "amber");
    }

    const activeCourtPlayers = safeCourts.flatMap((court) => [...(court.a || []), ...(court.b || [])]);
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
      showToast(attendanceNames.length > 0 ? "출석관리 기준으로 대기열을 동기화했습니다" : "참석투표 기준으로 대기열을 동기화했습니다", "green");
    }
  };

  const addQueue = () => {
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    const raw = manualName.trim();
    if (!raw) return showToast("이름을 입력해주세요", "amber");

    const isMember = members.some((m) => m.status !== "탈퇴" && (m.nick === raw || m.name === raw));
    const member = members.find((m) => m.status !== "탈퇴" && (m.nick === raw || m.name === raw));
    const name = isMember ? (member?.nick || raw) : `게스트:${raw}`;
    const activeCourtPlayers = safeCourts.flatMap((court) => [...(court.a || []), ...(court.b || [])]);

    if (queue.includes(name) || activeCourtPlayers.includes(name)) return showToast("이미 대기열 또는 코트에 있습니다", "amber");

    if (!isMember) {
      if (!manualGender) return showToast("현장 게스트는 성별을 선택해주세요", "amber");
      const duplicateGuest = Object.values(guestDetails).some((guest) => String(guest?.name || "").trim().toLowerCase() === raw.toLowerCase());
      if (duplicateGuest) return showToast("이미 등록된 게스트 이름입니다", "red");
      setGuestDetails((prev) => ({ ...prev, [name]: { name: raw, level: manualLevel, gender: manualGender } }));
    }

    setQueue((prev) => [...prev, name]);
    markQueueJoined([name]);
    setManualName("");
    setManualGender("");
    showToast(`${displayName(name)} 추가 완료`, "green");
  };

  const startGame = () => {
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    if (!next) return showToast("대기열에 4명 이상 필요합니다", "amber");
    if (next.court === "대기") return showToast("비어 있는 코트가 없습니다", "amber");
    const players = [...next.a, ...next.b];
    setCourts((prev) => prev.map((court) => court.name === next.court ? { ...court, status: "경기중", a: next.a, b: next.b, startedAt: Date.now() } : court));
    setQueue((prev) => prev.filter((name) => !players.includes(name)));
    clearQueueJoined(players);
    setPartnerRequests((prev) => prev.filter((request) => {
      const belongsToEvent = !request.eventId || String(request.eventId) === String(selectedEvent.id);
      const usedSameTeam = (next.a.includes(request.a) && next.a.includes(request.b)) || (next.b.includes(request.a) && next.b.includes(request.b));
      const isNormalRequest = !request.type || request.type === "normal";
      return !(belongsToEvent && usedSameTeam && isNormalRequest);
    }));
    showToast(`${next.court} 경기를 시작했어요`, "green");
  };

  const endGame = (courtName, winner = "무기록") => {
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    const court = safeCourts.find((item) => item.name === courtName);
    if (!court || court.status !== "경기중") return;
    const pairKey = (team) => [...team].sort().join("+");
    setRecentPairs((prev) => [pairKey(court.a), pairKey(court.b), ...prev].slice(0, 10));
    setGameResults((prev) => [{ id: Date.now(), eventId: selectedEvent?.id, eventTitle: selectedEvent?.title, court: courtName, matchType, a: court.a, b: court.b, winner, endedAt: new Date().toLocaleString("ko-KR") }, ...prev].slice(0, 50));
    setPartnerRequests((prev) => prev.map((request) => {
      if (request.type !== "tournament_practice" || !request.eventId || String(request.eventId) !== String(selectedEvent.id)) return request;
      const sameTeam = (court.a.includes(request.a) && court.a.includes(request.b)) || (court.b.includes(request.a) && court.b.includes(request.b));
      if (!sameTeam) return request;
      const targetGames = Math.min(Number(request.targetGames) || 3, 3);
      return { ...request, targetGames, completedGames: Math.min((Number(request.completedGames) || 0) + 1, targetGames) };
    }));
    setQueue((prev) => [...prev, ...court.a, ...court.b]);
    markQueueJoined([...court.a, ...court.b]);
    setCourts((prev) => prev.map((item) => item.name === courtName ? { ...item, status: "대기", a: [], b: [], startedAt: null } : item));
    showToast(`${courtName} 경기 종료 · ${winner}`, "amber");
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
    const exists = partnerRequests.some((request) => String(request.eventId) === String(selectedEvent.id) && [request.a, request.b].sort().join("+") === [partnerA, partnerB].sort().join("+"));
    if (exists) return showToast("이미 등록된 파트너 요청입니다", "amber");
    setPartnerRequests((prev) => [{ id: Date.now(), eventId: selectedEvent?.id, a: partnerA, b: partnerB, type: partnerRequestType, targetGames: partnerRequestType === "tournament_practice" ? 3 : 1, completedGames: 0, createdAt: new Date().toLocaleString("ko-KR") }, ...prev]);
    setPartnerA("");
    setPartnerB("");
    setPartnerRequestType("normal");
    showToast(partnerRequestType === "tournament_practice" ? "대회 대비 파트너 조합을 등록했어요" : "파트너 요청을 등록했어요", "green");
  };

  const removePartnerRequest = (id) => {
    setPartnerRequests((prev) => prev.filter((request) => request.id !== id));
    showToast("파트너 요청을 삭제했습니다", "amber");
  };

  return {
    selectedEventId, setSelectedEventId,
    manualName, setManualName,
    manualLevel, setManualLevel,
    manualGender, setManualGender,
    partnerA, setPartnerA,
    partnerB, setPartnerB,
    partnerRequestType, setPartnerRequestType,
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
    displayName,
    displayTeam,
    getGender,
    getScore,
    getWaitMinutes,
    teamScore,
    formatElapsed,
    syncFromAttendance,
    addQueue,
    startGame,
    endGame,
    removeQueue,
    deleteGameResult,
    addPartnerRequest,
    removePartnerRequest,
  };
}
