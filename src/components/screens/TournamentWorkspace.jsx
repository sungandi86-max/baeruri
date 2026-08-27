import React, { useEffect, useMemo, useState } from "react";
import { useTournaments } from "../../hooks/useTournaments";
import { useTournamentEntries } from "../../hooks/useTournamentEntries";
import { useTournamentIndividualMatches } from "../../hooks/useTournamentIndividualMatches";
import { getTournamentStepAvailability } from "../../utils/tournaments";
import { TournamentHeader } from "./tournament/TournamentHeader";
import { TournamentSettings } from "./tournament/TournamentSettings";
import { TournamentTeams } from "./tournament/TournamentTeams";
import { TournamentGroups } from "./tournament/TournamentGroups";
import { TournamentSchedule } from "./tournament/TournamentSchedule";
import { TournamentOperations } from "./tournament/TournamentOperations";
import { TournamentResults } from "./tournament/TournamentResults";
import { TournamentEntries } from "./tournament/TournamentEntries";
import { IndividualMatchSetup } from "./tournament/IndividualMatchSetup";
import { IndividualOperations } from "./tournament/IndividualOperations";
import { IndividualStandings } from "./tournament/IndividualStandings";

export function TournamentWorkspace({ enabled = true, canManage = false, canMutate = false }) {
  const directory = useTournaments({ enabled, canMutate });
  const entryDirectory = useTournamentEntries({
    tournamentId: directory.selectedTournamentId,
    enabled: Boolean(enabled && canMutate),
    canMutate,
    onTeamsChanged: directory.refreshDetail,
  });
  const individualDirectory = useTournamentIndividualMatches({
    tournamentId: directory.selectedTournamentId,
    enabled: Boolean(enabled && directory.selectedTournament?.competition_type === "individual_points"),
    canMutate,
  });
  const [activeStep, setActiveStep] = useState("settings");
  const [creating, setCreating] = useState(false);
  const availability = useMemo(() => directory.selectedTournament?.competition_type === "individual_points" ? getIndividualStepAvailability(directory.selectedTournament, entryDirectory.entries, individualDirectory.matches, canMutate) : getTournamentStepAvailability(directory.selectedTournament, directory.teams, directory.matches), [canMutate, directory.matches, directory.selectedTournament, directory.teams, entryDirectory.entries, individualDirectory.matches]);
  useEffect(() => { if (!directory.selectedTournament) setActiveStep("settings"); }, [directory.selectedTournament]);
  useEffect(() => { setActiveStep("settings"); }, [directory.selectedTournament?.competition_type]);

  const content = directory.loading && !directory.tournaments.length ? <LoadingState /> : renderStep({ activeStep, directory, entryDirectory, individualDirectory, canManage, canMutate, onAdvance: setActiveStep });
  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-6">
      <TournamentHeader tournaments={directory.tournaments} selectedId={directory.selectedTournamentId} onSelect={(id) => { setCreating(false); directory.setSelectedTournamentId(id); }} onCreateNew={() => { setCreating(true); setActiveStep("settings"); }} tournament={creating ? null : directory.selectedTournament} activeStep={creating ? "settings" : activeStep} onStepChange={setActiveStep} availability={creating ? { settings: true } : availability} canManage={canManage} canViewEntries={canMutate} />
      {directory.errorMessage ? <p className="rounded-2xl bg-baeruri-pink-soft px-4 py-3 text-sm text-baeruri-pink-strong" role="alert">{directory.errorMessage}</p> : null}
      {individualDirectory.errorMessage ? <p className="rounded-2xl bg-baeruri-pink-soft px-4 py-3 text-sm text-baeruri-pink-strong" role="alert">{individualDirectory.errorMessage}</p> : null}
      {creating ? <TournamentSettings tournament={null} canManage={canManage} canMutate={canMutate} saving={directory.saving} onCreate={directory.createTournament} onUpdate={directory.updateTournament} onDelete={directory.deleteTournament} onSaved={() => { setCreating(false); setActiveStep("entries"); }} /> : content}
    </div>
  );
}

function renderStep({ activeStep, directory, entryDirectory, individualDirectory, canManage, canMutate, onAdvance }) {
  const common = { canManage, canMutate, saving: directory.saving };
  if (activeStep === "settings") return <TournamentSettings tournament={directory.selectedTournament} {...common} onCreate={directory.createTournament} onUpdate={directory.updateTournament} onDelete={directory.deleteTournament} onSaved={() => onAdvance(canMutate ? "entries" : directory.selectedTournament?.competition_type === "individual_points" ? "operation" : "teams")} />;
  if (!directory.selectedTournament) return null;
  const isIndividual = directory.selectedTournament.competition_type === "individual_points";
  if (activeStep === "entries" && canMutate) return <TournamentEntries tournament={directory.selectedTournament} entries={entryDirectory.entries} teams={directory.teams} loading={entryDirectory.loading} saving={entryDirectory.saving} errorMessage={entryDirectory.errorMessage} canMutate={canMutate} pairingEnabled={!isIndividual} onPair={entryDirectory.pair} onUnpair={entryDirectory.unpair} onSetStatus={entryDirectory.setStatus} />;
  if (isIndividual && activeStep === "individualSchedule") return <IndividualMatchSetup tournament={directory.selectedTournament} entries={entryDirectory.entries} matches={individualDirectory.matches} canMutate={canMutate} saving={individualDirectory.saving} onReplaceMatches={individualDirectory.replaceMatches} />;
  if (isIndividual && activeStep === "operation") return <IndividualOperations tournament={directory.selectedTournament} entries={entryDirectory.entries} matches={individualDirectory.matches} canManage={canManage} canMutate={canMutate} saving={individualDirectory.saving} onSetMatchState={individualDirectory.setMatchState} />;
  if (isIndividual && activeStep === "results") return <IndividualStandings tournament={directory.selectedTournament} entries={entryDirectory.entries} matches={individualDirectory.matches} />;
  if (activeStep === "teams") return <TournamentTeams teams={directory.teams} {...common} onCreate={directory.createTeam} onUpdate={directory.updateTeam} onDelete={directory.deleteTeam} />;
  if (activeStep === "groups") return <TournamentGroups tournament={directory.selectedTournament} teams={directory.teams} {...common} onUpdateGroups={directory.updateGroups} />;
  if (activeStep === "schedule") return <TournamentSchedule tournament={directory.selectedTournament} teams={directory.teams} matches={directory.matches} {...common} onReplaceGroupMatches={directory.replaceGroupMatches} onReplaceKnockoutMatches={directory.replaceKnockoutMatches} />;
  if (activeStep === "operation") return <TournamentOperations tournament={directory.selectedTournament} teams={directory.teams} matches={directory.matches} {...common} onSetMatchState={directory.setMatchState} />;
  return <TournamentResults tournament={directory.selectedTournament} teams={directory.teams} matches={directory.matches} />;
}

function getIndividualStepAvailability(tournament, entries, matches, canMutate) {
  return {
    settings: true,
    entries: Boolean(tournament && canMutate),
    individualSchedule: Boolean(tournament && canMutate && entries.filter((entry) => !["rejected", "cancelled"].includes(entry.status)).length >= 4),
    operation: matches.length > 0,
    results: matches.some((match) => match.status === "finished"),
  };
}

function LoadingState() { return <div className="baeruri-panel p-8 text-center text-sm text-baeruri-secondary" role="status">자체대회 정보를 불러오고 있어요.</div>; }
