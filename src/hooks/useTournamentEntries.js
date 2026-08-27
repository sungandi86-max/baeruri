import { useCallback, useEffect, useState } from "react";
import {
  fetchTournamentEntries,
  getTournamentEntryErrorMessage,
  pairTournamentEntries,
  setTournamentEntryStatus,
  unpairTournamentTeam,
} from "../services/tournamentEntries";

export function useTournamentEntries({ tournamentId, enabled, canMutate, onTeamsChanged }) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const refresh = useCallback(async () => {
    if (!enabled || !tournamentId) {
      setEntries([]);
      setErrorMessage("");
      return [];
    }
    setLoading(true);
    setErrorMessage("");
    try {
      const next = await fetchTournamentEntries(tournamentId);
      setEntries(next);
      return next;
    } catch (error) {
      const message = getTournamentEntryErrorMessage(error);
      setErrorMessage(message);
      throw error;
    } finally {
      setLoading(false);
    }
  }, [enabled, tournamentId]);

  const mutate = useCallback(async (operation, refreshTeams = false) => {
    if (!canMutate) return { ok: false, message: "실제 운영진 권한이 필요한 작업이에요." };
    setSaving(true);
    setErrorMessage("");
    try {
      const data = await operation();
      await refresh();
      if (refreshTeams) await onTeamsChanged();
      return { ok: true, data };
    } catch (error) {
      const message = getTournamentEntryErrorMessage(error);
      setErrorMessage(message);
      return { ok: false, message };
    } finally {
      setSaving(false);
    }
  }, [canMutate, onTeamsChanged, refresh]);

  useEffect(() => { void refresh().catch(ignoreSurfacedEntryError); }, [refresh]);

  return {
    entries,
    loading,
    saving,
    errorMessage,
    refresh,
    pair: (entryIds, values) => mutate(() => pairTournamentEntries(tournamentId, entryIds, values), true),
    unpair: (teamId) => mutate(() => unpairTournamentTeam(teamId), true),
    setStatus: (entryId, status) => mutate(() => setTournamentEntryStatus(entryId, status)),
  };
}

function ignoreSurfacedEntryError() {
  return undefined;
}
