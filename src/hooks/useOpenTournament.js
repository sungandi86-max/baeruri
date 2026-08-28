import { useEffect, useState } from "react";
import { fetchTournaments, TOURNAMENT_STATUS } from "../services/tournaments";

export function useOpenTournament(enabled = true) {
  const [openTournament, setOpenTournament] = useState(null);

  useEffect(() => {
    let active = true;
    if (!enabled) {
      setOpenTournament(null);
      return () => { active = false; };
    }

    fetchTournaments()
      .then((tournaments) => {
        if (!active) return;
        const nextOpenTournament = tournaments
          .filter((tournament) => tournament.status === TOURNAMENT_STATUS.open)
          .sort(compareTournamentDates)[0] || null;
        setOpenTournament(nextOpenTournament);
      })
      .catch(() => {
        if (active) setOpenTournament(null);
      });

    return () => { active = false; };
  }, [enabled]);

  return openTournament;
}

function compareTournamentDates(left, right) {
  if (!left.held_on) return 1;
  if (!right.held_on) return -1;
  return String(left.held_on).localeCompare(String(right.held_on));
}
