import { useCallback, useEffect, useState } from "react";
import {
  fetchTournamentIndividualMatches,
  getTournamentIndividualMatchErrorMessage,
  replaceTournamentIndividualMatches,
  setTournamentIndividualMatchState,
} from "../services/tournamentIndividualMatches";

export function useTournamentIndividualMatches({ tournamentId, enabled, canMutate }) {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const refresh = useCallback(async () => {
    if (!enabled || !tournamentId) {
      setMatches([]);
      setErrorMessage("");
      return [];
    }
    setLoading(true);
    setErrorMessage("");
    try {
      const next = await fetchTournamentIndividualMatches(tournamentId);
      setMatches(next);
      return next;
    } catch (error) {
      setErrorMessage(getTournamentIndividualMatchErrorMessage(error));
      throw error;
    } finally {
      setLoading(false);
    }
  }, [enabled, tournamentId]);

  const mutate = useCallback(async (operation) => {
    if (!canMutate) return { ok: false, message: "실제 운영진 권한이 있어야 저장할 수 있어요." };
    setSaving(true);
    setErrorMessage("");
    try {
      const data = await operation();
      await refresh();
      return { ok: true, data };
    } catch (error) {
      const message = getTournamentIndividualMatchErrorMessage(error);
      setErrorMessage(message);
      return { ok: false, message };
    } finally {
      setSaving(false);
    }
  }, [canMutate, refresh]);

  useEffect(() => { void refresh().catch(ignoreSurfacedError); }, [refresh]);

  return {
    matches,
    loading,
    saving,
    errorMessage,
    refresh,
    replaceMatches: (payload) => mutate(() => replaceTournamentIndividualMatches(tournamentId, payload)),
    setMatchState: (matchId, status, scoreA, scoreB) => mutate(() => setTournamentIndividualMatchState(matchId, status, scoreA, scoreB)),
  };
}

function ignoreSurfacedError() {
  return undefined;
}
