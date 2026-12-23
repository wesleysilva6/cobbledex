// Conquistas dos treinadores, calculadas a partir dos torneios, partidas e times.
import { tr } from "../lib/i18n";
import type { Mon } from "../lib/data";
import type { Completion, Match, Participation, Season, Tournament, Trainer } from "./logic";

export type Badge = { id: string; icon: string; name: string; desc: string; got: boolean; detail?: string };
export type BadgeData = { tours: Tournament[]; parts: Participation[]; matches: Match[]; seasons: Season[]; dex: Record<string, Mon>; completions?: Completion[] };

/** Partidas decididas (sem folga) do treinador, da mais antiga para a mais nova. */
const myMatches = (id: string, ms: Match[]) =>
  ms.filter((m) => m.winner_id && !m.is_bye && (m.a_id === id || m.b_id === id))
    .sort((a, b) => (a.played_at || "").localeCompare(b.played_at || "") || a.round - b.round);

export function badgesFor(t: Trainer, d: BadgeData): Badge[] {
  const id = t.id;
  const finished = d.tours.filter((x) => x.status === "finished").sort((a, b) => (a.finished_at || "").localeCompare(b.finished_at || ""));
  const played = new Set(d.parts.filter((p) => p.trainer_id === id).map((p) => p.tournament_id));
  const titles = finished.filter((x) => x.winner_id === id);
  const ms = myMatches(id, d.matches);
  const wins = ms.filter((m) => m.winner_id === id).length;

  // maior sequência de vitórias
  let streak = 0, best = 0;
  for (const m of ms) { streak = m.winner_id === id ? streak + 1 : 0; best = Math.max(best, streak); }

  // campeão sem perder nenhuma partida no torneio
  const unbeaten = titles.filter((x) => !ms.some((m) => m.tournament_id === x.id && m.winner_id !== id));

  // pódio em 3 torneios seguidos (dos que ele jogou)
  const mine = finished.filter((x) => played.has(x.id));
  let run = 0, podiumRun = 0;
  for (const x of mine) { run = [x.winner_id, x.runner_up_id, x.third_id].includes(id) ? run + 1 : 0; podiumRun = Math.max(podiumRun, run); }

  // campeão com o time todo do próprio elemento
  const teamOf = (tid: string) => d.parts.find((p) => p.tournament_id === tid && p.trainer_id === id)?.team || [];
  const specialist = titles.filter((x) => {
    const team = teamOf(x.id).map((m) => d.dex[m]).filter(Boolean);
    return team.length >= 3 && team.every((p) => p.types.some((tp) => t.types.includes(tp)));
  });

  const seasonTitles = d.seasons.filter((s) => s.champion_id === id);
  const n = (x: number) => (x > 1 ? `×${x}` : undefined);
  const challenges = (d.completions || []).filter((c) => c.trainer_id === id).length;

  return [
    { id: "debut", icon: "🎒", name: tr("Estreia", "Debut"), desc: tr("Jogou o primeiro torneio.", "Played a first tournament."), got: played.size >= 1 },
    { id: "veteran", icon: "🎖️", name: tr("Veterano", "Veteran"), desc: tr("Disputou 5 torneios.", "Played 5 tournaments."), got: played.size >= 5, detail: `${played.size}/5` },
    { id: "first", icon: "🥇", name: tr("Primeiro título", "First title"), desc: tr("Venceu um torneio.", "Won a tournament."), got: titles.length >= 1, detail: n(titles.length) },
    { id: "bi", icon: "👑", name: tr("Bicampeão", "Two-time champion"), desc: tr("Venceu 2 torneios.", "Won 2 tournaments."), got: titles.length >= 2 },
    { id: "legend", icon: "🐉", name: tr("Lenda", "Legend"), desc: tr("Venceu 5 torneios.", "Won 5 tournaments."), got: titles.length >= 5, detail: `${Math.min(titles.length, 5)}/5` },
    { id: "unbeaten", icon: "🛡️", name: tr("Invicto", "Unbeaten"), desc: tr("Foi campeão sem perder nenhuma partida.", "Won a tournament without losing a match."), got: unbeaten.length > 0, detail: n(unbeaten.length) },
    { id: "podium", icon: "📈", name: tr("Sempre no pódio", "Always on the podium"), desc: tr("Ficou no pódio em 3 torneios seguidos.", "Made the podium in 3 tournaments in a row."), got: podiumRun >= 3, detail: `${Math.min(podiumRun, 3)}/3` },
    { id: "specialist", icon: "🎯", name: tr("Especialista", "Specialist"), desc: tr("Foi campeão com o time todo do próprio elemento.", "Won a tournament with a team fully of their own element."), got: specialist.length > 0 },
    { id: "streak", icon: "🔥", name: tr("Embalado", "On fire"), desc: tr("Venceu 5 partidas seguidas.", "Won 5 matches in a row."), got: best >= 5, detail: `${Math.min(best, 5)}/5` },
    { id: "gladiator", icon: "⚔️", name: tr("Gladiador", "Gladiator"), desc: tr("Venceu 10 partidas.", "Won 10 matches."), got: wins >= 10, detail: `${Math.min(wins, 10)}/10` },
    { id: "season", icon: "🌟", name: tr("Mestre da temporada", "Season master"), desc: tr("Terminou uma temporada em 1º no ranking.", "Finished a season at the top of the ranking."), got: seasonTitles.length > 0, detail: seasonTitles.map((s) => s.name).join(", ") || undefined },
    { id: "challenger", icon: "🎯", name: tr("Desafiante", "Challenger"), desc: tr("Cumpriu 3 desafios da semana.", "Completed 3 weekly challenges."), got: challenges >= 3, detail: `${Math.min(challenges, 3)}/3` },
  ];
}
