import { validateDrawPlayers } from "../../utils/drawSafety";
import { applyCompletedGameToPartnerRequests } from "../../utils/partnerRequests";
import { parseCourtNumber } from "./courtModel";

const COURT_RESULT_CODES = Object.freeze({
  "A팀 승": "team_a",
  "B팀 승": "team_b",
  "무기록": "no_record",
});

export function createGameActions(context) {
  const {
    preferredContext, activeCourts, activeQueue, canManage, clearPinnedRecommendation, clearQueueJoined, currentCourtPlayers,
    displayName, markQueueJoined, matchType, next, queueWritable, resolveMemberId,
    safeCourts, selectedEvent, setCourts, setGameResults, setManualPlayers,
    setPartnerRequests, setQueue, setRecentPairs, showToast, supabaseCourt,
    supabaseMode, supabaseQueue, manualPlayers,
  } = context;

  const startManualGame = async () => {
    const live = context.getCurrentState?.() || context;
    if (String(live.selectedEvent?.id) !== String(selectedEvent?.id)) return showToast("정모가 변경됐어요. 다시 확인해주세요", "amber");
    if (!live.canManage) return showToast("운영진만 자유대진을 시작할 수 있어요", "amber");
    if (supabaseMode && !queueWritable) return showToast("Supabase 대기열 연결을 확인한 뒤 다시 시도해주세요", "amber");
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    const players = manualPlayers.filter(Boolean);
    if (players.length !== 4 || new Set(players).size !== 4) return showToast("서로 다른 선수 4명을 선택해주세요", "amber");
    if (validateDrawPlayers(players, { members: live.members, guestDetails: live.guestDetails, playing: live.currentCourtPlayers }) || players.some((id) => !live.isParticipantEligible(id))) return showToast("참석 상태를 다시 확인해주세요", "amber");
    if (players.some((player) => !live.activeQueue.includes(player))) return showToast("현재 대기 중인 선수만 자유대진에 배정할 수 있어요", "amber");
    if (players.some((player) => currentCourtPlayers.includes(player))) return showToast("이미 경기 중인 선수는 자유대진에 배정할 수 없어요", "amber");
    const openCourt = live.activeCourts.find((court) => court.status !== "경기중");
    if (!openCourt) return showToast("비어 있는 코트가 없습니다", "amber");
    let startedAt = Date.now();
    let gameId = `${selectedEvent.id}-${openCourt.name}-${startedAt}`;
    if (supabaseMode) {
      const playerIds = players.map(resolveMemberId);
      if (playerIds.some((id) => !id)) return showToast("Supabase 회원 ID가 연결되지 않은 참가자가 있어 경기를 만들 수 없습니다", "amber");
      const result = await supabaseCourt.createAndStart({ courtNumber: parseCourtNumber(openCourt.name), playerIds });
      if (!result.ok) { preferredContext?.refresh(); return showToast(result.message, "amber"); }
      gameId = result.match.id;
      startedAt = result.match.started_at ? new Date(result.match.started_at).getTime() : startedAt;
      await supabaseQueue.refresh();
    }
    if (!supabaseMode) {
      setCourts((current) => current.map((court) => court.name === openCourt.name ? { ...court, status: "경기중", a: players.slice(0, 2), b: players.slice(2, 4), startedAt, gameId } : court));
      setQueue((current) => current.filter((name) => !players.includes(name)));
      clearQueueJoined(players);
    }
    setManualPlayers(["", "", "", ""]);
    showToast(`${openCourt.name} 자유대진을 시작했어요`, "green");
  };

  const replaceCourtPlayer = async (courtName, currentPlayer, replacementPlayer) => {
    const live = context.getCurrentState?.() || context;
    if (String(live.selectedEvent?.id) !== String(selectedEvent?.id)) return showToast("정모가 변경됐어요. 다시 확인해주세요", "amber");
    if (!live.canManage) return showToast("운영진만 선수를 교체할 수 있어요", "amber");
    if (supabaseMode && !queueWritable) return showToast("Supabase 대기열 연결을 확인한 뒤 다시 시도해주세요", "amber");
    if (!replacementPlayer || currentPlayer === replacementPlayer) return;
    if (!live.isParticipantEligible(replacementPlayer) || live.currentCourtPlayers.includes(replacementPlayer)) return showToast("현재 참석한 대기 선수만 교체할 수 있어요", "amber");
    const court = live.activeCourts.find((item) => item.name === courtName);
    if (!court || court.status !== "경기중" || !live.activeQueue.includes(replacementPlayer)) return showToast("현재 대기 중인 선수만 교체할 수 있어요", "amber");
    if (![...court.a, ...court.b].includes(currentPlayer)) return showToast("선수가 변경됐어요. 코트를 다시 확인해주세요", "amber");
    const nextA = court.a.map((player) => player === currentPlayer ? replacementPlayer : player);
    const nextB = court.b.map((player) => player === currentPlayer ? replacementPlayer : player);
    if (supabaseMode) {
      const playerIds = [...nextA, ...nextB].map(resolveMemberId);
      if (playerIds.some((id) => !id)) return showToast("Supabase 회원 ID 연결을 확인해주세요", "amber");
      const result = await supabaseCourt.replacePlayers(court.gameId, playerIds);
      if (!result.ok) return showToast(result.message, "amber");
      await supabaseQueue.refresh();
    }
    const returning = live.isParticipantEligible(currentPlayer) ? [currentPlayer] : [];
    if (!supabaseMode) {
      setCourts((current) => current.map((item) => item.name === courtName ? { ...item, a: nextA, b: nextB } : item));
      setQueue((current) => [...returning, ...current.filter((player) => player !== replacementPlayer && player !== currentPlayer)]);
      markQueueJoined(returning);
      clearQueueJoined([replacementPlayer]);
    }
    showToast(`${displayName(currentPlayer)} → ${displayName(replacementPlayer)} 교체 완료`, "green");
  };

  const startGame = async () => {
    const live = context.getCurrentState?.() || context;
    if (!live.canManage) return showToast("운영진만 경기를 시작할 수 있어요", "amber");
    if (String(live.selectedEvent?.id) !== String(selectedEvent?.id)) return showToast("정모가 변경됐어요. 대진을 다시 확인해주세요", "amber");
    if (supabaseMode && !queueWritable) return showToast("Supabase 대기열 연결을 확인한 뒤 다시 시도해주세요", "amber");
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    if (!next) return showToast("대기열에 4명 이상 필요합니다", "amber");
    if (next.court === "대기") return showToast("비어 있는 코트가 없습니다", "amber");
    const target = live.activeCourts.find((court) => court.name === next.court);
    if (!target || target.status !== "대기") return showToast("해당 코트의 현재 경기를 먼저 종료해주세요", "amber");
    if (!Array.isArray(next.a) || !Array.isArray(next.b) || next.a.length !== 2 || next.b.length !== 2) return showToast("서로 다른 선수 4명이 필요합니다", "amber");
    if (supabaseMode && !next.matchId && !preferredContext?.ready) return showToast("희망 파트너 요청의 최신 상태를 확인한 뒤 다시 시도해주세요", "amber");
    const players = [...next.a, ...next.b];
    const invalid = validateDrawPlayers(players, { members: live.members, guestDetails: live.guestDetails, playing: live.currentCourtPlayers });
    if (invalid || players.some((id) => !live.isParticipantEligible(id) || !live.activeQueue.includes(id))) return showToast("참석 상태와 대기열이 변경됐어요. 대진을 다시 확인해주세요", "amber");
    let startedAt = Date.now();
    let gameId = `${selectedEvent.id}-${next.court}-${startedAt}`;
    if (supabaseMode) {
      if (!canManage) return;
      const playerIds = players.map(resolveMemberId);
      if (!next.matchId && playerIds.some((id) => !id)) return showToast("Supabase 회원 ID가 연결되지 않은 참가자가 있어 경기를 만들 수 없습니다", "amber");
      const result = next.matchId
        ? await supabaseCourt.start(next.matchId)
        : await supabaseCourt.createAndStart({ courtNumber: parseCourtNumber(next.court), playerIds, preferredRevision: preferredContext.revision });
      if (!result.ok) { preferredContext?.refresh(); return showToast(result.message, "amber"); }
      gameId = result.match.id;
      startedAt = result.match.started_at ? new Date(result.match.started_at).getTime() : startedAt;
      await supabaseQueue.refresh();
    }
    if (!supabaseMode) {
      setCourts((current) => current.map((court) => court.name === next.court ? { ...court, status: "경기중", a: next.a, b: next.b, startedAt, gameId } : court));
      setQueue((current) => current.filter((name) => !players.includes(name)));
      clearQueueJoined(players);
      setPartnerRequests((current) => (Array.isArray(current) ? current : []).filter((request) => {
        if (!request || typeof request !== "object") return true;
        const belongsToEvent = !request.eventId || String(request.eventId) === String(selectedEvent.id);
        const usedSameTeam = (next.a.includes(request.a) && next.a.includes(request.b)) || (next.b.includes(request.a) && next.b.includes(request.b));
        return !(belongsToEvent && usedSameTeam && (!request.type || request.type === "normal"));
      }));
    }
    clearPinnedRecommendation?.();
    showToast(`${next.court} 경기를 시작했어요`, "green");
  };

  const endGame = async (courtName, winner) => {
    const live = context.getCurrentState?.() || context;
    if (String(live.selectedEvent?.id) !== String(selectedEvent?.id)) return showToast("정모가 변경됐어요. 다시 확인해주세요", "amber");
    if (!live.canManage) return;
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    const court = (supabaseMode ? live.activeCourts : live.safeCourts).find((item) => item.name === courtName);
    if (!court || court.status !== "경기중") return;
    const gameId = court.gameId || `${selectedEvent.id}-${courtName}-${court.startedAt || Date.now()}`;
    const selectedWinner = winner === undefined && !supabaseMode ? "무기록" : winner;
    if (supabaseMode) {
      if (!canManage) return;
      const resultCode = COURT_RESULT_CODES[selectedWinner];
      if (!resultCode) return showToast("경기 결과를 다시 선택해주세요.", "amber");
      const result = await supabaseCourt.finish(gameId, resultCode);
      if (!result.ok) return showToast(result.message, "amber");
      await supabaseQueue.refresh();
      showToast(`${courtName} 경기 종료 · ${selectedWinner}`, "amber");
      return;
    }
    const completedGame = { id: gameId, eventId: selectedEvent.id, eventTitle: selectedEvent.title, court: courtName, matchType, a: court.a, b: court.b, winner: selectedWinner, endedAt: new Date().toLocaleString("ko-KR") };
    const pairKey = (team) => [...team].sort().join("+");
    const completedPairKeys = [pairKey(court.a), pairKey(court.b)];
    setRecentPairs((current) => [...completedPairKeys, ...current.filter((key) => !completedPairKeys.includes(key))].slice(0, 10));
    setGameResults((current) => [completedGame, ...current.filter((game) => String(game.id) !== String(gameId))].slice(0, 50));
    setPartnerRequests((current) => applyCompletedGameToPartnerRequests(current, { eventId: selectedEvent.id, game: completedGame }));
    if (!supabaseMode) {
      const returning = [...court.a, ...court.b].filter(live.isParticipantEligible);
      setQueue((current) => [...current, ...returning.filter((player) => !current.includes(player))]);
      markQueueJoined(returning);
    }
    setCourts((current) => current.map((item) => item.name === courtName ? { ...item, status: "대기", a: [], b: [], startedAt: null, gameId: null } : item));
    showToast(`${courtName} 경기 종료 · ${selectedWinner}`, "amber");
  };

  const cancelGame = async (courtName) => {
    const live = context.getCurrentState?.() || context;
    if (String(live.selectedEvent?.id) !== String(selectedEvent?.id)) return showToast("정모가 변경됐어요. 다시 확인해주세요", "amber");
    if (!live.canManage) return showToast("운영진만 경기를 취소할 수 있어요", "amber");
    const court = (supabaseMode ? live.activeCourts : live.safeCourts).find((item) => item.name === courtName);
    if (!court || court.status !== "경기중") return;
    if (supabaseMode) {
      const result = await supabaseCourt.cancel(court.gameId);
      if (!result.ok) return showToast(result.message, "amber");
      await supabaseQueue.refresh();
    } else {
      const returning = [...court.a, ...court.b].filter(live.isParticipantEligible);
      setQueue((current) => [...current, ...returning.filter((player) => !current.includes(player))]);
      markQueueJoined(returning);
      setCourts((current) => current.map((item) => item.name === courtName ? { ...item, status: "대기", a: [], b: [], startedAt: null, gameId: null } : item));
    }
    showToast(`${courtName} 경기를 취소했어요`, "amber");
  };

  return { startManualGame, replaceCourtPlayer, startGame, endGame, cancelGame };
}
