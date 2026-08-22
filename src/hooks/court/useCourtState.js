import { useState } from "react";
import { useLocalStorageState } from "../useLocalStorage";

const INITIAL_COURTS = [
  { name: "직코", status: "대기", a: [], b: [], startedAt: null },
  { name: "1코트", status: "대기", a: [], b: [], startedAt: null },
  { name: "2코트", status: "대기", a: [], b: [], startedAt: null },
  { name: "3코트", status: "대기", a: [], b: [], startedAt: null },
];

export function useCourtState(initialEventId) {
  const [selectedEventId, setSelectedEventId] = useState(initialEventId);
  const [queueByEvent, setQueueByEvent] = useLocalStorageState("funcock-queue-by-event", {});
  const [legacyPaused, setLegacyPaused] = useLocalStorageState("funcock-paused", []);
  const [queueJoinedAt, setQueueJoinedAt] = useLocalStorageState("funcock-queue-joined-at", {});
  const [recentPairs, setRecentPairs] = useLocalStorageState("funcock-recent-pairs", []);
  const [gameResults, setGameResults] = useLocalStorageState("funcock-game-results", []);
  const [partnerRequests, setPartnerRequests] = useLocalStorageState("funcock-partner-requests", []);
  const [courts, setCourts] = useLocalStorageState("funcock-courts", INITIAL_COURTS);
  const [manualName, setManualName] = useState("");
  const [partnerA, setPartnerA] = useState("");
  const [partnerB, setPartnerB] = useState("");
  const [partnerRequestType, setPartnerRequestType] = useState("normal");
  const [manualPlayers, setManualPlayers] = useState(["", "", "", ""]);
  const [matchType, setMatchType] = useState("여복");
  const [guestDetails] = useLocalStorageState("funcock-guest-details", {});
  const [nowTick, setNowTick] = useState(Date.now());

  return {
    selectedEventId, setSelectedEventId, queueByEvent, setQueueByEvent,
    legacyPaused, setLegacyPaused, queueJoinedAt, setQueueJoinedAt,
    recentPairs, setRecentPairs, gameResults, setGameResults,
    partnerRequests, setPartnerRequests, courts, setCourts,
    manualName, setManualName, partnerA, setPartnerA, partnerB, setPartnerB,
    partnerRequestType, setPartnerRequestType, manualPlayers, setManualPlayers,
    matchType, setMatchType, guestDetails, nowTick, setNowTick,
  };
}
