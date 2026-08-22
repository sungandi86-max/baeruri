import { isActivePartnerRequest } from "../../utils/partnerRequests";

export function createRecordActions(context) {
  const {
    partnerA, partnerB, partnerRequestType, safePartnerRequests, selectedEvent,
    setGameResults, setPartnerA, setPartnerB, setPartnerRequestType,
    setPartnerRequests, showToast,
  } = context;

  const deleteGameResult = (id) => {
    setGameResults((current) => current.filter((game) => game.id !== id));
    showToast("경기 기록을 삭제했습니다", "amber");
  };
  const addPartnerRequest = () => {
    if (!selectedEvent?.id) return showToast("먼저 정모를 선택해주세요", "amber");
    if (!partnerA || !partnerB) return showToast("파트너 요청할 두 명을 선택해주세요", "amber");
    if (partnerA === partnerB) return showToast("같은 사람은 선택할 수 없습니다", "amber");
    const pairKey = [partnerA, partnerB].sort().join("+");
    const exists = safePartnerRequests.some((request) => isActivePartnerRequest(request) && (!request.eventId || String(request.eventId) === String(selectedEvent.id)) && [request.a, request.b].sort().join("+") === pairKey);
    if (exists) return showToast("이미 등록된 파트너 요청입니다", "amber");
    setPartnerRequests((current) => [{
      id: Date.now(), eventId: selectedEvent.id, a: partnerA, b: partnerB,
      type: partnerRequestType, targetGames: partnerRequestType === "tournament_practice" ? 3 : 1,
      completedGames: 0, ...(partnerRequestType === "tournament_practice" ? { status: "active", completedGameIds: [] } : {}),
      createdAt: new Date().toLocaleString("ko-KR"),
    }, ...(Array.isArray(current) ? current : [])]);
    setPartnerA("");
    setPartnerB("");
    setPartnerRequestType("normal");
    showToast(partnerRequestType === "tournament_practice" ? "대회 대비 파트너 조합을 등록했어요" : "파트너 요청을 등록했어요", "green");
  };
  const removePartnerRequest = (id) => {
    setPartnerRequests((current) => (Array.isArray(current) ? current : []).filter((request) => !request || typeof request !== "object" || request.id !== id));
    showToast("파트너 요청을 삭제했습니다", "amber");
  };
  return { deleteGameResult, addPartnerRequest, removePartnerRequest };
}
