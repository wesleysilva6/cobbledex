// Arena: cliente Supabase, tipos e regras dos torneios (chaveamento, pontos corridos, avanço de vencedores).
import { useEffect, useRef } from "react";
import { tr } from "../lib/i18n";
import { supabase } from "./client";
export { supabase };
export { AuthCtx, useAuth, useAuthState, loadClient } from "./auth";

// ------------------------------------------------------------------ tipos
export type Trainer = {
  id: string; name: string; nickname: string | null; photo_url: string | null; types: string[];
  favorite_pokemon: string | null; bio: string | null; active: boolean; created_at: string;
};
export type Prize = { place: number; prize: string };
export type Points = { "1": number; "2": number; "3": number; win: number };
export type Tournament = {
  id: string; name: string; description: string | null; rules: string | null;
  format: "elimination" | "league" | "groups"; best_of: number;
  group_count: number; qualifiers: number; ko_draw: "cross" | "random"; repechage: boolean; status: "draft" | "running" | "finished";
  type_restriction: string[]; prizes: Prize[]; points: Points; starts_at: string | null;
  winner_id: string | null; runner_up_id: string | null; third_id: string | null; created_at: string; finished_at: string | null;
  season_id: string | null;
};
export type Season = { id: string; name: string; starts_on: string; ends_on: string | null; champion_id: string | null; created_at: string };
export type Match = {
  id: string; tournament_id: string; round: number; slot: number; a_id: string | null; b_id: string | null;
  a_score: number; b_score: number; winner_id: string | null; is_bye: boolean; played_at: string | null;
  stage: Stage; group_no: number;
};
/** main: chave principal (ou pontos corridos) · group/ko: grupos + mata-mata · rep: 1ª rodada (group_no 0) e repescagem (group_no 1; 2+ = desempates). */
export type Stage = "main" | "group" | "ko" | "rep";
export type Participant = { trainer_id: string; seed: number | null; group_no: number | null; team: string[] };
export type Participation = { tournament_id: string; trainer_id: string; team: string[] };
export type RankRow = Pick<Trainer, "id" | "name" | "nickname" | "photo_url" | "types" | "favorite_pokemon"> & {
  titles: number; runner_ups: number; thirds: number; tournaments: number; wins: number; losses: number; points: number;
};
export const DEFAULT_POINTS: Points = { "1": 10, "2": 6, "3": 3, win: 1 };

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

/** Ranking: pontos, depois títulos, vitórias e menos derrotas. O 1º é o "Mestre Pokémon". */
export const sortRanking = (rows: RankRow[]) => [...rows].sort((a, b) => b.points - a.points || b.titles - a.titles || b.runner_ups - a.runner_ups || b.wins - a.wins || a.losses - b.losses || a.name.localeCompare(b.name));

// ------------------------------------------------------------------ fotos
export async function uploadPhoto(file: File) {
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("trainers").upload(path, file, { cacheControl: "31536000", upsert: false, contentType: file.type });
  if (error) throw new Error(error.message);
  return supabase.storage.from("trainers").getPublicUrl(path).data.publicUrl;
}

// ------------------------------------------------------------------ chaveamento (mata-mata)
export const roundsFor = (n: number) => Math.max(1, Math.ceil(Math.log2(Math.max(2, n))));
/** Ordem clássica de sementes (1 enfrenta o último, 2 o penúltimo…), para os melhores só se cruzarem no fim. */
function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}
type NewMatch = Omit<Match, "id" | "played_at">;
const nextPow2 = (n: number) => 2 ** roundsFor(n);
export const shuffle = <T,>(xs: T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Monta a chave a partir da 1ª rodada já ordenada (slots em pares: [a0, b0, a1, b1…]). Folgas já avançam. */
function bracketFromSlots(tid: string, slots: (string | null)[], stage: Stage): NewMatch[] {
  const size = slots.length;
  const R = Math.log2(size);
  const ms: NewMatch[] = [];
  const blank = (round: number, slot: number): NewMatch => ({ tournament_id: tid, round, slot, a_id: null, b_id: null, a_score: 0, b_score: 0, winner_id: null, is_bye: false, stage, group_no: 0 });
  for (let s = 0; s < size / 2; s++) {
    const m = blank(1, s);
    m.a_id = slots[s * 2] ?? null; m.b_id = slots[s * 2 + 1] ?? null;
    if (!m.a_id || !m.b_id) { m.is_bye = true; m.winner_id = m.a_id || m.b_id; }
    ms.push(m);
  }
  for (let r = 2; r <= R; r++) for (let s = 0; s < size / 2 ** r; s++) ms.push(blank(r, s));
  if (size >= 4) ms.push(blank(R, 1)); // disputa de 3º lugar
  for (const m of ms.filter((x) => x.round === 1 && x.winner_id)) {
    const nx = ms.find((x) => x.round === 2 && x.slot === Math.floor(m.slot / 2));
    if (nx) { if (m.slot % 2 === 0) nx.a_id = m.winner_id; else nx.b_id = m.winner_id; }
  }
  return ms;
}
/** Chave por sementes (a 1ª enfrenta a última); faltando gente, as melhores sementes ganham folga. */
export const seededSlots = (seeds: string[]) => { const size = nextPow2(seeds.length); return seedOrder(size).map((s) => seeds[s - 1] ?? null); };

/** Gera todas as partidas do mata-mata. */
export const buildBracket = (tid: string, players: string[]) => bracketFromSlots(tid, seededSlots(players), "main");

/** Tabela de pontos corridos (método do círculo): todos contra todos, uma vez. */
export function buildLeague(tid: string, players: string[], stage: Stage = "main", group_no = 0): NewMatch[] {
  const ps: (string | null)[] = [...players];
  if (ps.length % 2) ps.push(null);
  const n = ps.length;
  const ms: NewMatch[] = [];
  for (let r = 0; r < n - 1; r++) {
    let slot = 0;
    for (let i = 0; i < n / 2; i++) {
      const a = ps[i], b = ps[n - 1 - i];
      if (a && b) ms.push({ tournament_id: tid, round: r + 1, slot: slot++, a_id: r % 2 ? b : a, b_id: r % 2 ? a : b, a_score: 0, b_score: 0, winner_id: null, is_bye: false, stage, group_no });
    }
    ps.splice(1, 0, ps.pop()!);
  }
  return ms;
}

export type Standing = { id: string; played: number; wins: number; losses: number; gf: number; ga: number; pts: number };
/**
 * Classificação dos pontos corridos: 3 pontos por vitória. Empate em pontos: mini-tabela só entre os empatados
 * (pontos e saldo nos jogos entre eles, aplicada de novo se ainda sobrar empate), depois saldo geral, vitórias nas partidas (games) e vitórias.
 */
export function standings(players: string[], matches: Match[]): Standing[] {
  const st = new Map(players.map((id) => [id, { id, played: 0, wins: 0, losses: 0, gf: 0, ga: 0, pts: 0 }]));
  const played = matches.filter((m) => m.winner_id && m.a_id && m.b_id && st.has(m.a_id) && st.has(m.b_id));
  for (const m of played) {
    const a = st.get(m.a_id!)!, b = st.get(m.b_id!)!;
    a.played++; b.played++;
    a.gf += m.a_score; a.ga += m.b_score; b.gf += m.b_score; b.ga += m.a_score;
    const w = m.winner_id === m.a_id ? a : b, l = w === a ? b : a;
    w.wins++; w.pts += 3; l.losses++;
  }
  const overall = (x: Standing, y: Standing) => (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || y.wins - x.wins;
  const tie = (block: Standing[]): Standing[] => {
    if (block.length < 2) return block;
    const ids = new Set(block.map((s) => s.id));
    const mini = new Map(block.map((s) => [s.id, { pts: 0, diff: 0 }]));
    for (const m of played) {
      if (!ids.has(m.a_id!) || !ids.has(m.b_id!)) continue;
      const a = mini.get(m.a_id!)!, b = mini.get(m.b_id!)!;
      a.diff += m.a_score - m.b_score; b.diff += m.b_score - m.a_score;
      (m.winner_id === m.a_id ? a : b).pts += 3;
    }
    const key = (s: Standing) => `${mini.get(s.id)!.pts}:${mini.get(s.id)!.diff}`;
    const sorted = [...block].sort((x, y) => mini.get(y.id)!.pts - mini.get(x.id)!.pts || mini.get(y.id)!.diff - mini.get(x.id)!.diff);
    const groups = chunkBy(sorted, key);
    if (groups.length === 1) return sorted.sort(overall); // a mini-tabela não separou ninguém
    return groups.flatMap((g) => tie(g));
  };
  const byPts = [...st.values()].sort((a, b) => b.pts - a.pts);
  return chunkBy(byPts, (s) => String(s.pts)).flatMap((g) => tie(g));
}
/** Agrupa itens vizinhos com a mesma chave (a lista já vem ordenada). */
function chunkBy<T>(xs: T[], key: (x: T) => string): T[][] {
  const out: T[][] = [];
  for (const x of xs) { const last = out[out.length - 1]; if (last && key(last[0]) === key(x)) last.push(x); else out.push([x]); }
  return out;
}

// ------------------------------------------------------------------ grupos + mata-mata
export const groupLetter = (g: number) => String.fromCharCode(64 + g);

/** Distribui nos grupos: sorteado (aleatório) ou pelos potes da ordem de inscrição (zigue-zague, 1º no A, 2º no B…). */
export function drawGroups(players: string[], groups: number, random: boolean): Map<string, number> {
  const list = random ? shuffle(players) : players;
  const out = new Map<string, number>();
  list.forEach((id, i) => {
    const row = Math.floor(i / groups), col = i % groups;
    out.set(id, 1 + (random || row % 2 === 0 ? col : groups - 1 - col));
  });
  return out;
}

/** Classificação de cada grupo. */
export function groupTables(parts: Participant[], matches: Match[]) {
  const gs = [...new Set(parts.map((p) => p.group_no).filter((g): g is number => !!g))].sort((a, b) => a - b);
  return gs.map((g) => ({ g, table: standings(parts.filter((p) => p.group_no === g).map((p) => p.trainer_id), matches.filter((m) => m.stage === "group" && m.group_no === g)) }));
}

/** Chave do mata-mata a partir dos classificados. Cruzado: 1º A × 2º B, 1º B × 2º A… (mesmo grupo só se cruza na final). */
export function knockoutSlots(t: Tournament, parts: Participant[], matches: Match[], mode: "cross" | "random"): (string | null)[] {
  const tables = groupTables(parts, matches);
  const N = t.qualifiers, G = tables.length;
  const pos = (k: number) => tables.map((x) => x.table[k]?.id ?? null);
  const quals = Array.from({ length: N }, (_, k) => pos(k)).flat().filter((x): x is string => !!x);
  if (quals.length < 2) throw new Error("Classificados insuficientes para o mata-mata.");
  if (mode === "random") return seededSlots(shuffle(quals));
  const firsts = pos(0), seconds = pos(1);
  const pow2 = (n: number) => n > 0 && (n & (n - 1)) === 0;
  if (N === 2 && G === 1) return [firsts[0], seconds[0]];
  if (N === 2 && G % 2 === 0 && pow2(G * 2) && firsts.every(Boolean) && seconds.every(Boolean)) {
    const top: (string | null)[] = [], bottom: (string | null)[] = [];
    for (let i = 0; i < G; i += 2) {
      top.push(firsts[i], seconds[i + 1]);
      bottom.push(firsts[i + 1], seconds[i]);
    }
    return [...top, ...bottom];
  }
  // outros tamanhos: 1ºs como cabeças de chave, 2ºs na ordem inversa dos grupos, e assim por diante
  const seeds = Array.from({ length: N }, (_, k) => (k % 2 ? pos(k).reverse() : pos(k))).flat().filter((x): x is string => !!x);
  return seededSlots(seeds);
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

// ------------------------------------------------------------------ mata-mata com repescagem
// Quando o nº de jogadores não é potência de 2, em vez de dar folga: todos jogam a 1ª rodada; os vencedores
// entram na chave e os perdedores (mais quem sobrou, se o nº for ímpar) jogam a repescagem todos contra todos.
// Os melhores da repescagem completam a chave. Empate que a tabela não desfaz (ex.: 3 com 1V 1D) vira rodada de desempate.
export const isPow2 = (n: number) => n > 0 && (n & (n - 1)) === 0;
export const usesRepechage = (t: Pick<Tournament, "format" | "repechage">, n: number) => t.format === "elimination" && t.repechage && n > 2 && !isPow2(n);
/** Tamanho da chave principal: a menor potência de 2 acima do nº de vencedores da 1ª rodada (6 jogadores → 3 vencedores → chave de 4). */
export const repBracketSize = (n: number) => 2 ** (Math.floor(Math.log2(Math.floor(n / 2))) + 1);
/** Contas da repescagem para `n` jogadores (para mostrar antes de iniciar). */
export function repechageCounts(n: number) {
  const winners = Math.floor(n / 2), pool = n - winners, size = repBracketSize(n);
  return { opening: winners, winners, pool, spots: size - winners, size, poolMatches: (pool * (pool - 1)) / 2, total: winners + (pool * (pool - 1)) / 2 + size - 1 + (size >= 4 ? 1 : 0) };
}

/** 1ª rodada: pares na ordem da lista; com nº ímpar, o último fica sem partida e vai para a repescagem. */
export function buildOpening(tid: string, players: string[]): NewMatch[] {
  return Array.from({ length: Math.floor(players.length / 2) }, (_, s) => ({
    tournament_id: tid, round: 1, slot: s, a_id: players[s * 2], b_id: players[s * 2 + 1], a_score: 0, b_score: 0, winner_id: null, is_bye: false, stage: "rep" as Stage, group_no: 0,
  }));
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
const loserOf = (m: Match) => (m.winner_id ? (m.winner_id === m.a_id ? m.b_id : m.a_id) : null);
const levelPlayers = (ms: Match[]) => [...new Set(ms.flatMap((m) => [m.a_id, m.b_id]).filter((x): x is string => !!x))];

export type RepLevel = { g: number; players: string[]; need: number; matches: Match[]; table: Standing[] };
export type RepPlan = {
  winners: string[]; pool: string[]; leftover: string | null; spots: number; size: number;
  openingDone: boolean; levels: RepLevel[];
  /** fase que falta criar (nível da repescagem e quem joga) */
  create: { g: number; players: string[] } | null;
  /** classificados da repescagem, quando ela terminou */
  qualifiers: string[] | null;
};

/** Lê as partidas e diz em que pé está a repescagem. */
export function repechagePlan(players: string[], matches: Match[]): RepPlan {
  const rep = matches.filter((m) => m.stage === "rep");
  const opening = rep.filter((m) => m.group_no === 0).sort((a, b) => a.slot - b.slot);
  const inOpening = opening.flatMap((m) => [m.a_id, m.b_id]);
  const leftover = players.find((p) => !inOpening.includes(p)) ?? null;
  const size = repBracketSize(players.length);
  const winners = opening.map((m) => m.winner_id).filter((x): x is string => !!x);
  const openingDone = opening.length > 0 && opening.every((m) => m.winner_id);
  const pool = openingDone ? [...opening.map((m) => loserOf(m)!), ...(leftover ? [leftover] : [])] : [];
  const spots = size - opening.length;
  const plan: RepPlan = { winners, pool, leftover, spots, size, openingDone, levels: [], create: null, qualifiers: null };
  if (!openingDone) return plan;

  const chosen: string[] = [];
  let candidates = pool, need = spots;
  for (let g = 1; ; g++) {
    const ms = rep.filter((m) => m.group_no === g);
    if (!ms.length || !sameSet(levelPlayers(ms), candidates)) { plan.create = { g, players: candidates }; return plan; }
    const table = standings(candidates, ms);
    plan.levels.push({ g, players: candidates, need, matches: ms, table });
    if (!ms.every((m) => m.winner_id)) return plan;
    const key = (s: Standing) => `${s.pts}|${s.gf - s.ga}|${s.gf}`;
    const cut = table[need - 1], next = table[need];
    const tied = next && key(cut) === key(next) ? table.filter((s) => key(s) === key(cut)) : [];
    if (tied.length >= 3) { // empate em 3 ou mais na linha de corte: confronto direto não resolve, joga-se um desempate
      const above = table.slice(0, table.findIndex((s) => key(s) === key(cut))).map((s) => s.id);
      chosen.push(...above);
      need -= above.length;
      candidates = tied.map((s) => s.id);
      continue;
    }
    chosen.push(...table.slice(0, need).map((s) => s.id));
    plan.qualifiers = chosen;
    return plan;
  }
}

/** Evita revanche da 1ª rodada logo na chave: se dois que já se enfrentaram caírem juntos, troca o adversário com outro confronto. */
export function avoidRematches(slots: (string | null)[], opening: Pick<Match, "a_id" | "b_id">[]): (string | null)[] {
  const met = (x: string | null, y: string | null) => !!x && !!y && opening.some((m) => (m.a_id === x && m.b_id === y) || (m.a_id === y && m.b_id === x));
  const s = [...slots];
  for (let i = 0; i < s.length; i += 2) {
    if (!met(s[i], s[i + 1])) continue;
    for (let j = 0; j < s.length; j += 2) {
      if (j !== i && s[j + 1] && !met(s[i], s[j + 1]) && !met(s[j], s[i + 1])) { [s[i + 1], s[j + 1]] = [s[j + 1], s[i + 1]]; break; }
    }
  }
  return s;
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

// ------------------------------------------------------------------ editar chaveamento (admin)
/** Fase cujos confrontos o admin pode trocar: a 1ª rodada com repescagem, ou a 1ª rodada da chave (main/ko). `locked` se já tem resultado. */
export type BracketEdit = { stage: Stage; slots: (string | null)[]; pool: string[]; allowBye: boolean; locked: boolean };
export function bracketEdit(t: Pick<Tournament, "format">, players: string[], matches: Match[]): BracketEdit | null {
  if (t.format === "league") return null;
  const played = (ms: Match[]) => ms.some((m) => m.winner_id && !m.is_bye);
  const bySlot = (a: Match, b: Match) => a.slot - b.slot;
  const stage: Stage = t.format === "groups" ? "ko" : "main";
  const bracket = matches.filter((m) => m.stage === stage);
  if (bracket.length) {
    const slots = bracket.filter((m) => m.round === 1).sort(bySlot).flatMap((m) => [m.a_id, m.b_id]);
    return { stage, slots, pool: slots.filter((x): x is string => !!x), allowBye: true, locked: played(bracket) };
  }
  const opening = matches.filter((m) => m.stage === "rep" && m.group_no === 0).sort(bySlot);
  if (opening.length) return { stage: "rep", slots: opening.flatMap((m) => [m.a_id, m.b_id]), pool: players, allowBye: false, locked: played(opening) };
  return null;
}

/** Problema nos confrontos escolhidos (ou null se estão ok). */
export function bracketEditError(e: BracketEdit, slots: (string | null)[]): string | null {
  const used = slots.filter((x): x is string => !!x);
  if (new Set(used).size !== used.length) return tr("Tem treinador em mais de uma partida.", "A trainer is in more than one match.");
  if (!e.allowBye && used.length !== slots.length) return tr("Preencha os dois lados de todas as partidas.", "Fill both sides of every match.");
  for (let i = 0; i < slots.length; i += 2) if (!slots[i] && !slots[i + 1]) return tr(`A partida ${i / 2 + 1} está vazia.`, `Match ${i / 2 + 1} is empty.`);
  const missing = e.pool.filter((p) => !used.includes(p)).length;
  if (e.allowBye && missing) return tr(`Falta colocar ${missing} treinador(es) na chave.`, `${missing} trainer(s) still need a spot.`);
  return null;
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

/** Fase da partida, para travar a edição de uma fase quando a seguinte já tem resultado. */
export const phaseOf = (m: Match) => (m.stage === "rep" ? m.group_no : Number.MAX_SAFE_INTEGER);
export const phaseLocked = (m: Match, all: Match[]) => all.some((x) => phaseOf(x) > phaseOf(m) && x.winner_id && !x.is_bye);

// ------------------------------------------------------------------ escrita (admin)
/** Grava o resultado de uma partida e, no mata-mata, leva o vencedor (e o perdedor da semi) adiante. */
export async function setResult(t: Tournament, all: Match[], m: Match, aScore: number, bScore: number, winner: string | null) {
  await q(supabase.from("matches").update({ a_score: aScore, b_score: bScore, winner_id: winner, played_at: winner ? new Date().toISOString() : null }).eq("id", m.id).select());
  const matches = all.map((x) => (x.id === m.id ? { ...x, a_score: aScore, b_score: bScore, winner_id: winner } : x));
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
    const patch = { [side]: who, a_score: 0, b_score: 0, winner_id: null, played_at: null } as Partial<Match>;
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
