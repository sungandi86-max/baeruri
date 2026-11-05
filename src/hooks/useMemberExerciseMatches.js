import { useMemo } from "react";
import { projectMemberCourtMatches } from "../services/memberExercise";
import { useCourtMatchHistory } from "./useCourtMatchHistory";

export function useMemberExerciseMatches({ member, events }) {
  const memberId = member?.supabaseMember?.id || "";
  const enabled = Boolean(memberId);
  const directory = useCourtMatchHistory({ events, enabled });
  const matches = useMemo(
    () => projectMemberCourtMatches({ matches: directory.matches, memberId }),
    [directory.matches, memberId],
  );
  return { ...directory, matches };
}
