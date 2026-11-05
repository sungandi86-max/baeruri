import { getRealName } from "../../utils/identity";
import { getBaeruriMemberType } from "../../utils/baeruriFees";

export function createQueueActions(context) {
  const {
    activeCourts, attendance, displayName, guestDetails, legacyPaused, manualName,
    members, paused, queue, resolveMemberId, selectedEvent, setCourts,
    setLegacyPaused, setManualName, setQueue, showToast, supabaseMode,
    supabaseQueue, votes, markQueueJoined, clearQueueJoined,
  } = context;

  const syncFromAttendance = async () => {
    const live = context.getCurrentState?.() || context;
    if (String(live.selectedEvent?.id) !== String(selectedEvent?.id)) return;
    const { activeCourts, attendance, votes, queue, members, guestDetails } = live;
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    const attendanceNames = Object.entries(attendance)
      .filter(([key, status]) => key.startsWith(`${selectedEvent.id}-`) && status === "출석")
      .map(([key]) => {
        const memberId = key.slice(String(selectedEvent.id).length + 1);
        const member = members.find((item) => String(item.id) === String(memberId));
        return member && getRealName(member) ? String(member.id) : null;
      }).filter(Boolean);
    const voteNames = Object.entries(votes?.[selectedEvent.id] || {})
      .filter(([id, type]) => type === "참석" && !["취소", "노쇼"].includes(attendance[`${selectedEvent.id}-${id}`]))
      .map(([id]) => {
        const member = members.find((item) => String(item.id) === String(id));
        return member && getRealName(member) ? String(member.id) : null;
      }).filter(Boolean);
    const activeCourtPlayers = activeCourts.flatMap((court) => [...(court.a || []), ...(court.b || [])]);
    const isLegacyGuestIdentity = (identity) => {
      const key = String(identity);
      const removed = votes?.[selectedEvent.id]?.[key] === "불참" || ["취소", "노쇼"].includes(attendance[`${selectedEvent.id}-${key}`]);
      return !removed && !members.some((member) => String(member.id) === key) && (key.startsWith("guest-") || key.startsWith("게스트:") || Boolean(guestDetails[key]));
    };
    const sourceNames = [...attendanceNames, ...voteNames, ...[...queue, ...activeCourtPlayers].filter(isLegacyGuestIdentity)];
    const names = sourceNames.filter((name, index, rows) => rows.indexOf(name) === index);

    const queueOnlyNames = names.filter((name) => !activeCourtPlayers.includes(name));

    if (supabaseMode) {
      const memberIds = queueOnlyNames.map(resolveMemberId).filter(Boolean);
      if (memberIds.length !== queueOnlyNames.length) return showToast("Supabase 회원 ID가 연결되지 않은 참가자가 있어 동기화할 수 없어요", "amber");
      const result = await supabaseQueue.sync(memberIds);
      if (!result.ok) return showToast(result.message, "amber");
      showToast("현장 출석과 참석 확정 기준으로 대기열을 동기화했습니다", "green");
      return;
    }

    clearQueueJoined(queue.filter((id) => !queueOnlyNames.includes(id)));
    setQueue(queueOnlyNames);
    markQueueJoined(queueOnlyNames);
    setLegacyPaused((current) => current.filter((name) => queueOnlyNames.includes(name)));
    setCourts((current) => current.map((court) => {
      if (court.status === "경기중" || [...court.a, ...court.b].every((id) => names.includes(id))) return court;
      const nextA = (court.a || []).filter((player) => names.includes(player));
      const nextB = (court.b || []).filter((player) => names.includes(player));
      const stillPlaying = nextA.length + nextB.length > 0;
      return { ...court, a: nextA, b: nextB, status: stillPlaying ? court.status : "대기", startedAt: stillPlaying ? court.startedAt : null };
    }));
    const removedPlayers = activeCourtPlayers.filter((player) => !names.includes(player));
    showToast(removedPlayers.length > 0 ? `진행 선수 ${removedPlayers.length}명의 취소는 경기 종료 또는 교체 후 반영해주세요` : "현장 출석과 참석 확정 기준으로 대기열을 동기화했습니다", removedPlayers.length > 0 ? "amber" : "green");
  };

  const addQueue = async () => {
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    const member = members.find((item) => item.status !== "탈퇴" && String(item.id) === String(manualName));
    if (!member || !getRealName(member)) return showToast("가입 승인된 실명 회원을 선택해주세요", "amber");
    if (getBaeruriMemberType(member) === "게스트" && votes?.[selectedEvent.id]?.[member.id] !== "참석") return showToast("이 정모에 참가 확정된 게스트 회원만 추가할 수 있습니다", "amber");
    const name = String(member.id);
    const courtPlayers = activeCourts.flatMap((court) => [...(court.a || []), ...(court.b || [])]);
    if (queue.includes(name) || courtPlayers.includes(name)) return showToast("이미 대기열 또는 코트에 있습니다", "amber");
    if (supabaseMode) {
      const memberId = resolveMemberId(name);
      if (!memberId) return showToast("Supabase 회원 ID가 연결되지 않아 추가할 수 없어요", "amber");
      const result = await supabaseQueue.add(memberId);
      if (!result.ok) return showToast(result.message, "amber");
    } else {
      setQueue((current) => [...current, name]);
      markQueueJoined([name]);
    }
    setManualName("");
    showToast(`${displayName(name)} 추가 완료`, "green");
  };

  const moveQueue = async (name, direction) => {
    if (supabaseMode) {
      const index = queue.indexOf(name);
      const targetIndex = index + direction;
      if (index < 0 || targetIndex < 0 || targetIndex >= queue.length) return;
      const result = await supabaseQueue.move(name, targetIndex + 1);
      if (!result.ok) showToast(result.message, "amber");
      return;
    }
    setQueue((current) => {
      const index = current.indexOf(name);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const nextQueue = [...current];
      [nextQueue[index], nextQueue[target]] = [nextQueue[target], nextQueue[index]];
      return nextQueue;
    });
  };

  const togglePaused = async (name) => {
    if (supabaseMode) {
      const result = await supabaseQueue.setPaused(name, !paused.includes(name));
      if (!result.ok) showToast(result.message, "amber");
      return;
    }
    setLegacyPaused((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name]);
  };

  const removeQueue = async (name) => {
    const live = context.getCurrentState?.() || context;
    if ([...live.activeCourts, ...(live.safeCourts || [])].some((court) => court.status === "경기중" && [...court.a, ...court.b].includes(name))) {
      showToast("진행 중인 선수는 먼저 교체하거나 경기를 종료해주세요", "amber");
      return { ok: false, code: "PLAYER_PLAYING" };
    }
    if (supabaseMode) {
      const result = await supabaseQueue.remove(name);
      if (!result.ok) showToast(result.message, "amber");
      return;
    }
    setQueue((current) => current.filter((item) => item !== name));
    clearQueueJoined([name]);
    setLegacyPaused((current) => current.filter((item) => item !== name));
    setCourts((current) => current.map((court) => {
      const nextA = (court.a || []).filter((player) => player !== name);
      const nextB = (court.b || []).filter((player) => player !== name);
      const stillPlaying = nextA.length + nextB.length > 0;
      return { ...court, a: nextA, b: nextB, status: stillPlaying ? court.status : "대기", startedAt: stillPlaying ? court.startedAt : null };
    }));
  };

  return { syncFromAttendance, addQueue, moveQueue, togglePaused, removeQueue };
}
