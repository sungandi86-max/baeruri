import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createTournament,
  createTournamentTeam,
  deleteTournament,
  deleteTournamentTeam,
  fetchTournamentMatches,
  fetchTournamentTeams,
  fetchTournaments,
  getTournamentErrorMessage,
  replaceTournamentGroupMatches,
  replaceTournamentKnockoutMatches,
  setTournamentMatchState,
  updateTournament,
  updateTournamentTeam,
} from "../services/tournaments";

export function useTournaments({ enabled, canMutate }) {
  const [tournaments, setTournaments] = useState([]);
  const [selectedTournamentId, setSelectedTournamentId] = useState("");
  const [teams, setTeams] = useState([]);
  const [matches, setMatches] = useState([]);
  const [detailTournamentId, setDetailTournamentId] = useState("");
  const [loading, setLoading] = useState(Boolean(enabled));
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const detailRequestRef = useRef(0);

  const selectedTournament = useMemo(
    () => tournaments.find((tournament) => tournament.id === selectedTournamentId) || null,
    [selectedTournamentId, tournaments],
  );

  const refreshList = useCallback(async (preferredId = "") => {
    if (!enabled) {
      setTournaments([]); setSelectedTournamentId(""); setLoading(false);
      return [];
    }
    setLoading(true); setErrorMessage("");
    try {
      const next = await fetchTournaments();
      setTournaments(next);
      setSelectedTournamentId((current) => {
        const requested = preferredId || current;
        return next.some((item) => item.id === requested) ? requested : next[0]?.id || "";
      });
      return next;
    } catch (error) {
      setErrorMessage(getTournamentErrorMessage(error));
      throw error;
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  const refreshDetail = useCallback(async () => {
    const requestId = detailRequestRef.current + 1;
    detailRequestRef.current = requestId;
    if (!enabled || !selectedTournamentId) {
      setTeams([]); setMatches([]); setDetailTournamentId("");
      return { teams: [], matches: [] };
    }
    setLoading(true); setErrorMessage("");
    try {
      const [nextTeams, nextMatches] = await Promise.all([
        fetchTournamentTeams(selectedTournamentId),
        fetchTournamentMatches(selectedTournamentId),
      ]);
      if (detailRequestRef.current !== requestId) return { teams: nextTeams, matches: nextMatches };
      setTeams(nextTeams); setMatches(nextMatches); setDetailTournamentId(selectedTournamentId);
      return { teams: nextTeams, matches: nextMatches };
    } catch (error) {
      if (detailRequestRef.current === requestId) setErrorMessage(getTournamentErrorMessage(error));
      throw error;
    } finally {
      if (detailRequestRef.current === requestId) setLoading(false);
    }
  }, [enabled, selectedTournamentId]);

  const mutate = useCallback(async (operation, refreshMode = "detail") => {
    if (!canMutate) return { ok: false, message: "실제 운영진 권한이 있어야 저장할 수 있어요." };
    setSaving(true); setErrorMessage("");
    try {
      const result = await operation();
      if (refreshMode === "list") await refreshList(result?.id || selectedTournamentId);
      else await refreshDetail();
      return { ok: true, data: result };
    } catch (error) {
      const message = getTournamentErrorMessage(error);
      setErrorMessage(message);
      return { ok: false, message };
    } finally {
      setSaving(false);
    }
  }, [canMutate, refreshDetail, refreshList, selectedTournamentId]);

  useEffect(() => { void refreshList().catch(ignoreSurfacedDirectoryError); }, [refreshList]);
  useEffect(() => { void refreshDetail().catch(ignoreSurfacedDirectoryError); }, [refreshDetail]);

  return {
    tournaments, selectedTournament, selectedTournamentId, setSelectedTournamentId,
    teams: detailTournamentId === selectedTournamentId ? teams : [],
    matches: detailTournamentId === selectedTournamentId ? matches : [],
    loading, saving, errorMessage,
    refresh: async () => { await refreshList(selectedTournamentId); await refreshDetail(); },
    refreshDetail,
    createTournament: (values) => mutate(() => createTournament(values), "list"),
    updateTournament: (values) => mutate(() => updateTournament(selectedTournamentId, values), "list"),
    deleteTournament: () => mutate(async () => { await deleteTournament(selectedTournamentId); return null; }, "list"),
    createTeam: (values) => mutate(() => createTournamentTeam({ ...values, tournament_id: selectedTournamentId })),
    updateTeam: (teamId, values) => mutate(() => updateTournamentTeam(teamId, values)),
    deleteTeam: (teamId) => mutate(() => deleteTournamentTeam(teamId)),
    updateGroups: (assignments) => mutate(() => Promise.all(assignments.map((team) => updateTournamentTeam(team.id, { group_code: team.group_code })))),
    replaceGroupMatches: (payload) => mutate(() => replaceTournamentGroupMatches(selectedTournamentId, payload)),
    replaceKnockoutMatches: (payload) => mutate(() => replaceTournamentKnockoutMatches(selectedTournamentId, payload)),
    setMatchState: (matchId, status, scoreA, scoreB) => mutate(() => setTournamentMatchState(matchId, status, scoreA, scoreB)),
  };
}

function ignoreSurfacedDirectoryError() {
  return undefined;
}
