// Arena: cliente Supabase, tipos e regras dos torneios (chaveamento, pontos corridos, avanço de vencedores).
import { useEffect, useRef } from "react";
import { tr } from "../lib/i18n";
import { supabase } from "./client";
import {
  sortRanking, buildLeague, bracketFromSlots, seededSlots, buildBracket, drawGroups, knockoutSlots, usesRepechage, buildOpening,
  repechagePlan, avoidRematches, bracketEditError, shuffle, standings,
  type Trainer, type Tournament, type Season, type Match, type Participant, type Participation, type RankRow, type NewMatch, type BracketEdit,
  type Challenge, type Completion, type Prediction, type WheelList, type Draft,
} from "./logic";
export * from "./logic";
export { supabase };
export { AuthCtx, useAuth, useAuthState, loadClient } from "./auth";


/** Lança o erro do Supabase (para os componentes tratarem em um lugar só). */
export async function q<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

// ------------------------------------------------------------------ leitura
export const listTrainers = () => q<Trainer[]>(supabase.from("trainers").select("*").order("name"));
export const getTrainer = (id: string) => q<Trainer>(supabase.from("trainers").select("*").eq("id", id).single());
export const listTournaments = () => q<Tournament[]>(supabase.from("tournaments").select("*").order("created_at", { ascending: false }));
export const getTournament = (id: string) => q<Tournament>(supabase.from("tournaments").select("*").eq("id", id).single());
export const listParticipants = (tid: string) => q<Participant[]>(supabase.from("tournament_participants").select("trainer_id, seed, group_no, team").eq("tournament_id", tid).order("seed"));
export const listMatches = (tid: string) => q<Match[]>(supabase.from("matches").select("*").eq("tournament_id", tid).order("round").order("slot"));
/** Ranking de uma temporada (null = todas as temporadas). */
export const listRanking = (season: string | null = null) => q<RankRow[]>(supabase.rpc("ranking_for", { p_season: season }));
export const allParticipations = () => q<Participation[]>(supabase.from("tournament_participants").select("tournament_id, trainer_id, team"));
export const allMatches = () => q<Match[]>(supabase.from("matches").select("*").not("winner_id", "is", null).eq("is_bye", false).order("played_at", { ascending: false }));
export const listSeasons = () => q<Season[]>(supabase.from("seasons").select("*").order("starts_on", { ascending: false }).order("created_at", { ascending: false }));
/** Temporada atual: a mais recente ainda aberta. */
export const currentSeason = (ss: Season[]) => ss.find((s) => !s.ends_on) ?? null;

/** Encerra a temporada aberta (o 1º do ranking dela vira o campeão) e abre outra. */
export async function newSeason(name: string, seasons: Season[]) {
  const cur = currentSeason(seasons);
  if (cur) {
    const top = sortRanking(await listRanking(cur.id))[0];
    await q(supabase.from("seasons").update({ ends_on: new Date().toISOString().slice(0, 10), champion_id: top && top.points > 0 ? top.id : null }).eq("id", cur.id).select());
  }
  const created = await q<Season>(supabase.from("seasons").insert({ name }).select().single());
  // torneios que ainda nem começaram passam para a temporada nova
  if (cur) await q(supabase.from("tournaments").update({ season_id: created.id }).eq("season_id", cur.id).eq("status", "draft").select());
  return created;
}
export const saveTeam = (tid: string, trainer: string, team: string[]) =>
  q(supabase.from("tournament_participants").update({ team: team.slice(0, 6) }).eq("tournament_id", tid).eq("trainer_id", trainer).select());

/** Recarrega quando algo muda no banco (Supabase Realtime). Várias mudanças seguidas viram uma recarga só. */
export function useLive(key: string, subs: { table: string; filter?: string }[], onChange: () => void) {
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    let timer: number | undefined;
    const ch = supabase.channel(`live:${key}:${Math.random().toString(36).slice(2)}`);
    for (const s of subs) ch.on("postgres_changes" as never, { event: "*", schema: "public", table: s.table, ...(s.filter ? { filter: s.filter } : {}) }, () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => cb.current(), 350);
    });
    ch.subscribe();
    return () => { clearTimeout(timer); supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
export const trainerMatches = (id: string) => q<Match[]>(supabase.from("matches").select("*").or(`a_id.eq.${id},b_id.eq.${id}`).not("winner_id", "is", null).eq("is_bye", false).order("played_at", { ascending: false }));


// ------------------------------------------------------------------ agenda
/** Marca (ou desmarca) dia e hora de uma partida; o lembrete no Discord volta a valer para o novo horário. */
export const setSchedule = (matchId: string, when: string | null) =>
  q(supabase.from("matches").update({ scheduled_at: when, reminded: false }).eq("id", matchId).select());
/** Partidas marcadas e ainda sem resultado, de torneios em andamento. */
export async function upcomingMatches() {
  const running = await q<Pick<Tournament, "id" | "name">[]>(supabase.from("tournaments").select("id, name").eq("status", "running"));
  if (!running.length) return { matches: [] as Match[], tours: running };
  const ms = await q<Match[]>(supabase.from("matches").select("*").in("tournament_id", running.map((t) => t.id)).is("winner_id", null).eq("is_bye", false).not("a_id", "is", null).not("b_id", "is", null).order("scheduled_at", { ascending: true, nullsFirst: false }));
  return { matches: ms, tours: running };
}

// ------------------------------------------------------------------ desafios
export const listChallenges = () => q<Challenge[]>(supabase.from("challenges").select("*").order("starts_on", { ascending: false }).order("created_at", { ascending: false }));
export const listCompletions = () => q<Completion[]>(supabase.from("challenge_completions").select("*"));
export const toggleCompletion = async (challenge: string, trainer: string, done: boolean) => done
  ? q(supabase.from("challenge_completions").upsert({ challenge_id: challenge, trainer_id: trainer }).select())
  : q(supabase.from("challenge_completions").delete().eq("challenge_id", challenge).eq("trainer_id", trainer).select());

// ------------------------------------------------------------------ PIN dos treinadores
/** Respostas das funções com PIN ("ok" ou um código de erro). */
export function pinMessage(code: string) {
  const M: Record<string, [string, string]> = {
    bad_pin: ["PIN incorreto.", "Wrong PIN."],
    no_pin: ["Esse treinador ainda não tem PIN. Peça para o admin criar.", "This trainer has no PIN yet. Ask the admin."],
    locked: ["Muitas tentativas erradas. Espere 10 minutos.", "Too many wrong tries. Wait 10 minutes."],
    closed: ["Palpites encerrados para essa partida.", "Predictions are closed for this match."],
    bad_pick: ["Escolha um dos dois treinadores da partida.", "Pick one of the two trainers."],
    no_match: ["Partida não encontrada.", "Match not found."],
    not_owner: ["Só quem criou a lista pode mudar ela.", "Only the list's creator can change it."],
    bad_name: ["Dê um nome à lista (até 60 letras).", "Name the list (up to 60 characters)."],
    bad_items: ["A lista precisa ter de 1 a 200 opções.", "The list needs 1 to 200 options."],
    no_tournament: ["Torneio não encontrado.", "Tournament not found."],
    teams_closed: ["O envio de times está fechado: o torneio já começou ou o admin cadastra os times.", "Team submission is closed: the tournament has started or the admin records the teams."],
    not_in: ["Você não está inscrito neste torneio.", "You're not signed up for this tournament."],
    bad_team: ["Time inválido: até 6 Pokémon, sem repetir.", "Invalid team: up to 6 Pokémon, no duplicates."],
    banned: ["Esse Pokémon é proibido neste torneio.", "That Pokémon is banned in this tournament."],
    no_draft: ["O draft dessa partida ainda não começou.", "This match's draft hasn't started."],
    draft_closed: ["O draft dessa partida está fechado.", "This match's draft is closed."],
    not_player: ["Só quem joga a partida (ou o admin) pode começar o draft.", "Only the match's players (or the admin) can start the draft."],
    not_turn: ["Não é a sua vez.", "It's not your turn."],
    taken: ["Esse Pokémon já foi banido ou escolhido.", "That Pokémon was already banned or picked."],
    bad_mon: ["Esse Pokémon não está disponível nesta ação.", "That Pokémon isn't available for this action."],
    no_team: ["Os dois treinadores precisam ter o time cadastrado para o draft.", "Both trainers need a recorded team for the draft."],
    small_team: ["Algum time é pequeno demais para essa quantidade de bans e escolhas.", "A team is too small for that many bans and picks."],
    bad_config: ["O torneio está com o draft sem nenhuma ação. Ajuste na edição do torneio.", "The tournament's draft has no actions. Fix it in the tournament settings."],
  };
  return tr(...(M[code] || [code, code]));
}
/** Chama uma função com PIN e lança o erro já traduzido. */
async function withPin(fn: string, args: Record<string, unknown>) {
  const code = await q<string>(supabase.rpc(fn, args));
  if (code !== "ok") throw new Error(pinMessage(code));
}
export const trainersWithPin = () => q<string[]>(supabase.rpc("trainers_with_pin"));
export const verifyPin = (trainer: string, pin: string) => withPin("verify_pin", { p_trainer: trainer, p_pin: pin });
export const adminSetPin = (trainer: string, pin: string) => q(supabase.rpc("admin_set_pin", { p_trainer: trainer, p_pin: pin }));

// ------------------------------------------------------------------ time enviado pelo treinador
export const submitTeam = (trainer: string, pin: string, tid: string, team: string[]) => withPin("submit_team", { p_trainer: trainer, p_pin: pin, p_tournament: tid, p_team: team.slice(0, 6) });

// ------------------------------------------------------------------ draft
export const getMatch = (id: string) => q<Match>(supabase.from("matches").select("*").eq("id", id).single());
export const listDrafts = (tid: string) => q<Draft[]>(supabase.from("drafts").select("*").eq("tournament_id", tid));
export const getDraft = (matchId: string) => q<Draft[]>(supabase.from("drafts").select("*").eq("match_id", matchId)).then((r) => r[0] ?? null);
/** Admin começa sem PIN (trainer null); o treinador da partida começa com o PIN. */
export const draftStart = (trainer: string | null, pin: string, matchId: string) => withPin("draft_start", { p_trainer: trainer, p_pin: pin, p_match: matchId });
export const draftAct = (trainer: string | null, pin: string, matchId: string, mon: string) => withPin("draft_act", { p_trainer: trainer, p_pin: pin, p_match: matchId, p_mon: mon });
/** Acabou o tempo da vez: o banco confere o prazo; ban é perdido e escolha usa `mon` (sorteado por quem avisou). */
export async function draftTimeout(matchId: string, mon: string | null) {
  const code = await q<string>(supabase.rpc("draft_timeout", { p_match: matchId, p_mon: mon }));
  return code;
}
export const draftUndo = (d: Draft) => q(supabase.from("drafts").update({ actions: d.actions.slice(0, -1), status: "open", updated_at: new Date().toISOString() }).eq("match_id", d.match_id).select());
export const draftReset = (matchId: string) => q(supabase.from("drafts").delete().eq("match_id", matchId).select());

// ------------------------------------------------------------------ bolão
export const listPredictions = () => q<Prediction[]>(supabase.from("predictions").select("*"));
export const predict = (trainer: string, pin: string, match: string, pick: string | null) => withPin("predict", { p_trainer: trainer, p_pin: pin, p_match: match, p_pick: pick });
/** Partidas que entram no bolão: as de torneios em andamento ou encerrados que tenham os dois lados. */
export async function bolaoMatches() {
  const tours = await q<Pick<Tournament, "id" | "name" | "status" | "best_of" | "season_id" | "created_at">[]>(supabase.from("tournaments").select("id, name, status, best_of, season_id, created_at").neq("status", "draft"));
  if (!tours.length) return { tours, matches: [] as Match[] };
  const matches = await q<Match[]>(supabase.from("matches").select("*").in("tournament_id", tours.map((t) => t.id)).eq("is_bye", false).not("a_id", "is", null).not("b_id", "is", null));
  return { tours, matches };
}

// ------------------------------------------------------------------ roleta
export const listWheelLists = () => q<WheelList[]>(supabase.from("wheel_lists").select("*").order("name"));
export const saveWheelList = (trainer: string, pin: string, id: string | null, name: string, items: string[]) => withPin("save_wheel_list", { p_trainer: trainer, p_pin: pin, p_id: id, p_name: name, p_items: items });
export const deleteWheelList = (trainer: string, pin: string, id: string) => withPin("delete_wheel_list", { p_trainer: trainer, p_pin: pin, p_id: id });
/** Admin mexe em qualquer lista direto pela tabela. */
export const adminSaveWheelList = (id: string | null, name: string, items: string[]) => id
  ? q(supabase.from("wheel_lists").update({ name, items, updated_at: new Date().toISOString() }).eq("id", id).select())
  : q(supabase.from("wheel_lists").insert({ name, items }).select());
export const adminDeleteWheelList = (id: string) => q(supabase.from("wheel_lists").delete().eq("id", id).select());
export type WheelSpin = { id: string; created_at: string; title: string | null; rounds: unknown; by_trainer: string | null; by_admin: boolean };
export const liveSpin = (trainer: string | null, pin: string, title: string, rounds: unknown) => withPin("live_spin", { p_trainer: trainer, p_pin: pin, p_title: title, p_rounds: rounds });
export const lastSpin = () => q<WheelSpin[]>(supabase.from("wheel_spins").select("*").order("created_at", { ascending: false }).limit(1)).then((r) => r[0] ?? null);

// ------------------------------------------------------------------ fotos
export async function uploadPhoto(file: File) {
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("trainers").upload(path, file, { cacheControl: "31536000", upsert: false, contentType: file.type });
  if (error) throw new Error(error.message);
  return supabase.storage.from("trainers").getPublicUrl(path).data.publicUrl;
}


export async function generateKnockout(t: Tournament, parts: Participant[], matches: Match[], mode: "cross" | "random") {
  const slots = knockoutSlots(t, parts, matches, mode);
  await q(supabase.from("matches").delete().eq("tournament_id", t.id).eq("stage", "ko").select());
  await q(supabase.from("matches").insert(bracketFromSlots(t.id, slots, "ko")).select());
  await q(supabase.from("tournaments").update({ ko_draw: mode }).eq("id", t.id).select());
  await refreshPodium(t.id);
}
export async function clearKnockout(t: Tournament) {
  await q(supabase.from("matches").delete().eq("tournament_id", t.id).eq("stage", "ko").select());
  await refreshPodium(t.id);
}


/** Cria/refaz as fases seguintes da repescagem conforme os resultados (chamado a cada resultado lançado). */
export async function syncRepechage(tid: string) {
  const [ms, parts] = await Promise.all([listMatches(tid), listParticipants(tid)]);
  if (!ms.some((m) => m.stage === "rep" && m.group_no === 0)) return;
  const plan = repechagePlan(parts.map((p) => p.trainer_id), ms);
  const delMain = async () => { if (ms.some((m) => m.stage === "main")) await q(supabase.from("matches").delete().eq("tournament_id", tid).eq("stage", "main").select()); };
  const delLevelsFrom = async (g: number) => { if (ms.some((m) => m.stage === "rep" && m.group_no >= g)) await q(supabase.from("matches").delete().eq("tournament_id", tid).eq("stage", "rep").gte("group_no", g).select()); };

  if (!plan.openingDone) { await delLevelsFrom(1); await delMain(); return; }
  if (plan.create) {
    await delLevelsFrom(plan.create.g); await delMain();
    await q(supabase.from("matches").insert(buildLeague(tid, plan.create.players, "rep", plan.create.g)).select());
    return;
  }
  const lastG = plan.levels[plan.levels.length - 1].g;
  await delLevelsFrom(lastG + 1); // desempates que ficaram sobrando depois de uma correção
  if (!plan.qualifiers) { await delMain(); return; }
  const slots = avoidRematches(seededSlots([...plan.winners, ...plan.qualifiers]), ms.filter((m) => m.stage === "rep" && m.group_no === 0));
  const cur = ms.filter((m) => m.stage === "main" && m.round === 1).sort((a, b) => a.slot - b.slot).flatMap((m) => [m.a_id, m.b_id]);
  if (cur.length === slots.length && cur.every((x, i) => x === slots[i])) return; // a chave já está certa
  await delMain();
  await q(supabase.from("matches").insert(bracketFromSlots(tid, slots, "main")).select());
}


/** Grava os novos confrontos e refaz a chave daquela fase (as folgas avançam como no sorteio). */
export async function saveBracket(t: Tournament, e: BracketEdit, slots: (string | null)[]) {
  const err = bracketEditError(e, slots);
  if (err) throw new Error(err);
  const fresh = await listMatches(t.id);
  if (fresh.some((m) => m.stage === e.stage && m.winner_id && !m.is_bye)) throw new Error(tr("Essa fase já tem resultado lançado; limpe os resultados antes de editar a chave.", "This phase already has results; clear them before editing the bracket."));
  if (e.stage === "rep") {
    await q(supabase.from("matches").delete().eq("tournament_id", t.id).in("stage", ["rep", "main"]).select());
    await q(supabase.from("matches").insert(buildOpening(t.id, slots as string[])).select());
  } else {
    await q(supabase.from("matches").delete().eq("tournament_id", t.id).eq("stage", e.stage).select());
    await q(supabase.from("matches").insert(bracketFromSlots(t.id, slots, e.stage)).select());
  }
  await refreshPodium(t.id);
}


// ------------------------------------------------------------------ escrita (admin)
/** Grava o resultado de uma partida e, no mata-mata, leva o vencedor (e o perdedor da semi) adiante. */
export async function setResult(t: Tournament, all: Match[], m: Match, aScore: number, bScore: number, winner: string | null, walkover = false) {
  const wo = !!winner && walkover;
  await q(supabase.from("matches").update({ a_score: aScore, b_score: bScore, winner_id: winner, walkover: wo, played_at: winner ? new Date().toISOString() : null }).eq("id", m.id).select());
  const matches = all.map((x) => (x.id === m.id ? { ...x, a_score: aScore, b_score: bScore, winner_id: winner, walkover: wo } : x));
  if (m.stage === "rep") await syncRepechage(t.id);
  else if (m.stage !== "group" && t.format !== "league") await propagate(matches.filter((x) => x.stage === m.stage), { ...m, winner_id: winner });
  await refreshPodium(t.id);
}

async function propagate(all: Match[], m: Match) {
  const R = Math.max(...all.map((x) => x.round));
  if (m.round >= R) return; // final / 3º lugar
  const loser = m.winner_id ? (m.winner_id === m.a_id ? m.b_id : m.a_id) : null;
  const moves: [Match | undefined, "a_id" | "b_id", string | null][] = [
    [all.find((x) => x.round === m.round + 1 && x.slot === Math.floor(m.slot / 2)), m.slot % 2 === 0 ? "a_id" : "b_id", m.winner_id],
  ];
  if (m.round === R - 1) moves.push([all.find((x) => x.round === R && x.slot === 1), m.slot % 2 === 0 ? "a_id" : "b_id", loser]);
  for (const [nx, side, who] of moves) {
    if (!nx || nx[side] === who) continue;
    // mudou quem avança: a partida seguinte volta a ficar sem resultado
    const patch = { [side]: who, a_score: 0, b_score: 0, winner_id: null, walkover: false, played_at: null } as Partial<Match>;
    await q(supabase.from("matches").update(patch).eq("id", nx.id).select());
    const upd = { ...nx, ...patch } as Match;
    Object.assign(nx, upd);
    if (nx.round < R) await propagate(all, { ...upd, winner_id: null });
  }
}

/** Recalcula pódio e status do torneio a partir das partidas. */
export async function refreshPodium(tid: string) {
  const [t, ms, parts] = await Promise.all([getTournament(tid), listMatches(tid), listParticipants(tid)]);
  if (t.status === "draft" || !ms.length) return;
  let podium: (string | null)[] = [null, null, null];
  let done = false;
  if (t.format !== "league") {
    const ko = ms.filter((x) => x.stage === (t.format === "groups" ? "ko" : "main"));
    const R = Math.max(0, ...ko.map((x) => x.round));
    const fin = ko.find((x) => x.round === R && x.slot === 0);
    const third = ko.find((x) => x.round === R && x.slot === 1);
    if (fin?.winner_id) {
      // com 3 jogadores a disputa de 3º tem um lado só: quem está nela fica com o bronze
      const lone = third && (!third.a_id || !third.b_id) ? third.a_id || third.b_id : null;
      podium = [fin.winner_id, fin.winner_id === fin.a_id ? fin.b_id : fin.a_id, third?.winner_id ?? lone];
      done = !third || !!third.winner_id || !third.a_id || !third.b_id;
    }
  } else {
    done = ms.every((x) => x.winner_id);
    if (done) podium = standings(parts.map((p) => p.trainer_id), ms).slice(0, 3).map((s) => s.id);
  }
  await q(supabase.from("tournaments").update({
    winner_id: podium[0], runner_up_id: podium[1], third_id: podium[2],
    status: done ? "finished" : "running", finished_at: done ? new Date().toISOString() : null,
  }).eq("id", tid).select());
}

/** Sorteia (ou usa a ordem das sementes) e cria as partidas; o torneio passa a "em andamento". */
const shuffleArr = shuffle;
export async function startTournament(t: Tournament, players: string[], shuffle: boolean) {
  await q(supabase.from("matches").delete().eq("tournament_id", t.id).select());
  let ms: NewMatch[];
  if (t.format === "groups") {
    const groups = drawGroups(players, t.group_count, shuffle);
    for (const [trainer_id, group_no] of groups) await q(supabase.from("tournament_participants").update({ group_no }).eq("tournament_id", t.id).eq("trainer_id", trainer_id).select());
    ms = Array.from({ length: t.group_count }, (_, i) => buildLeague(t.id, players.filter((p) => groups.get(p) === i + 1), "group", i + 1)).flat();
  } else {
    const list = shuffle ? shuffleArr(players) : players;
    ms = t.format !== "elimination" ? buildLeague(t.id, list) : usesRepechage(t, list.length) ? buildOpening(t.id, list) : buildBracket(t.id, list);
  }
  if (ms.length) await q(supabase.from("matches").insert(ms).select());
  await q(supabase.from("tournaments").update({ status: "running", winner_id: null, runner_up_id: null, third_id: null, finished_at: null }).eq("id", t.id).select());
  await refreshPodium(t.id);
}

/** Volta o torneio para "rascunho" apagando as partidas (para mudar participantes). */
export async function resetTournament(t: Tournament) {
  await q(supabase.from("matches").delete().eq("tournament_id", t.id).select());
  await q(supabase.from("tournament_participants").update({ group_no: null }).eq("tournament_id", t.id).select());
  await q(supabase.from("tournaments").update({ status: "draft", winner_id: null, runner_up_id: null, third_id: null, finished_at: null }).eq("id", t.id).select());
}
