// Regras puras da Arena (sem Supabase): tipos, chaveamento, pontos corridos, repescagem, regras de time e estatísticas.
// Ficam separadas para poderem ser testadas (npm test).
import { tr, locale } from "../lib/i18n";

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
  banned_pokemon: string[]; ban_legends: boolean; allowed_gens: number[];
  /** treinadores enviam o próprio time com o PIN enquanto o torneio está em inscrições */
  self_teams: boolean;
  /** draft antes de cada partida: "team" (bane do time do outro) ou "open" (escolhe de todos); null = sem draft */
  draft_mode: DraftMode | null; draft_bans: number; draft_picks: number;
  /** segundos por vez no draft (0 = sem tempo) */
  draft_timer: number;
};
export type Season = { id: string; name: string; starts_on: string; ends_on: string | null; champion_id: string | null; created_at: string };
export type Match = {
  id: string; tournament_id: string; round: number; slot: number; a_id: string | null; b_id: string | null;
  a_score: number; b_score: number; winner_id: string | null; is_bye: boolean; played_at: string | null;
  stage: Stage; group_no: number; scheduled_at: string | null; reminded: boolean;
  /** vitória por W.O.: o adversário não apareceu (vale como vitória, mas não conta como batalha nas estatísticas) */
  walkover: boolean;
};
/** main: chave principal (ou pontos corridos) · group/ko: grupos + mata-mata · rep: 1ª rodada (group_no 0) e repescagem (group_no 1; 2+ = desempates). */
export type Stage = "main" | "group" | "ko" | "rep";
export type Participant = { trainer_id: string; seed: number | null; group_no: number | null; team: string[] };
export type Participation = { tournament_id: string; trainer_id: string; team: string[] };
export type RankRow = Pick<Trainer, "id" | "name" | "nickname" | "photo_url" | "types" | "favorite_pokemon"> & {
  titles: number; runner_ups: number; thirds: number; tournaments: number; wins: number; losses: number; challenges: number; points: number;
};
export const DEFAULT_POINTS: Points = { "1": 10, "2": 6, "3": 3, win: 1 };

/** Ranking: pontos, depois títulos, vitórias e menos derrotas. O 1º é o "Mestre Pokémon". */
export const sortRanking = (rows: RankRow[]) => [...rows].sort((a, b) => b.points - a.points || b.titles - a.titles || b.runner_ups - a.runner_ups || b.wins - a.wins || a.losses - b.losses || a.name.localeCompare(b.name));

// ------------------------------------------------------------------ chaveamento (mata-mata)
export const roundsFor = (n: number) => Math.max(1, Math.ceil(Math.log2(Math.max(2, n))));
/** Ordem clássica de sementes (1 enfrenta o último, 2 o penúltimo…), para os melhores só se cruzarem no fim. */
export function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}
export type NewMatch = Omit<Match, "id" | "played_at" | "scheduled_at" | "reminded" | "walkover">;
export const nextPow2 = (n: number) => 2 ** roundsFor(n);
export const shuffle = <T,>(xs: T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Monta a chave a partir da 1ª rodada já ordenada (slots em pares: [a0, b0, a1, b1…]). Folgas já avançam. */
export function bracketFromSlots(tid: string, slots: (string | null)[], stage: Stage): NewMatch[] {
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

/** Fase da partida, para travar a edição de uma fase quando a seguinte já tem resultado. */
export const phaseOf = (m: Match) => (m.stage === "rep" ? m.group_no : Number.MAX_SAFE_INTEGER);
export const phaseLocked = (m: Match, all: Match[]) => all.some((x) => phaseOf(x) > phaseOf(m) && x.winner_id && !x.is_bye);

/** Data e hora curtas de uma partida marcada ("sáb., 21 dez., 20:00"). */
export const fmtWhen = (iso: string) => new Date(iso).toLocaleString(locale, { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

// ------------------------------------------------------------------ desafios, bolão, roleta (tipos)
export type Challenge = {
  id: string; title: string; description: string | null; kind: string; params: Record<string, unknown>; points: number;
  starts_on: string; ends_on: string | null; season_id: string | null; created_at: string;
};
export type Completion = { challenge_id: string; trainer_id: string; note: string | null; completed_at: string };
export type Prediction = { match_id: string; trainer_id: string; pick: string; created_at: string };
export type WheelList = { id: string; name: string; items: string[]; created_by: string | null; created_at: string; updated_at: string };

// ------------------------------------------------------------------ regras de time por torneio
export const LEGEND_LABELS = ["legendary", "mythical", "restricted", "ultra_beast", "paradox"];
export type RuleMon = { id: string; name: string; types: string[]; gen?: number; labels?: string[] };
export type TeamRules = Pick<Tournament, "type_restriction" | "banned_pokemon" | "ban_legends" | "allowed_gens">;
export type TeamIssue = { id: string; reason: string };

export const hasTeamRules = (t: TeamRules) => t.type_restriction.length > 0 || t.banned_pokemon.length > 0 || t.ban_legends || t.allowed_gens.length > 0;

/** Problemas do time em relação às regras do torneio (um por Pokémon, o primeiro motivo que achar). */
export function teamIssues(t: TeamRules, team: string[], dex: Record<string, RuleMon>): TeamIssue[] {
  const out: TeamIssue[] = [];
  const seen = new Set<string>();
  for (const id of team) {
    const p = dex[id];
    if (!p) continue;
    let reason = "";
    if (seen.has(id)) reason = tr("repetido no time", "duplicated in the team");
    else if (t.banned_pokemon.includes(id)) reason = tr("proibido neste torneio", "banned in this tournament");
    else if (t.ban_legends && p.labels?.some((l) => LEGEND_LABELS.includes(l))) reason = tr("lendários e míticos são proibidos", "legendaries and mythicals are banned");
    else if (t.allowed_gens.length && p.gen && !t.allowed_gens.includes(p.gen)) reason = tr(`é da geração ${p.gen}`, `is from generation ${p.gen}`);
    else if (t.type_restriction.length && !p.types.some((tp) => t.type_restriction.includes(tp))) reason = tr("tipo fora da regra", "type not allowed");
    seen.add(id);
    if (reason) out.push({ id, reason });
  }
  return out;
}

// ------------------------------------------------------------------ estatísticas
type Decided = Pick<Match, "tournament_id" | "a_id" | "b_id" | "winner_id" | "is_bye"> & { walkover?: boolean };
const decided = <M extends Decided>(ms: M[]) => ms.filter((m) => m.winner_id && !m.is_bye && m.a_id && m.b_id);
/** Partidas que foram batalha de verdade (sem W.O.): base das estatísticas de tipos e rivalidades. */
const battles = <M extends Decided>(ms: M[]) => decided(ms).filter((m) => !m.walkover);

/** Quantas vezes cada Pokémon foi escalado (um por torneio/treinador), do mais usado para o menos. */
export function usageCounts(parts: Pick<Participation, "team">[]): [string, number][] {
  const c = new Map<string, number>();
  for (const p of parts) for (const id of new Set(p.team)) c.set(id, (c.get(id) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export type TypeRate = { type: string; played: number; wins: number };
/** Para cada tipo: em quantas partidas o time tinha um Pokémon desse tipo e quantas venceu. */
export function typeWinRates(matches: Decided[], parts: Participation[], dex: Record<string, RuleMon>): TypeRate[] {
  const team = new Map(parts.map((p) => [`${p.tournament_id}:${p.trainer_id}`, p.team]));
  const acc = new Map<string, TypeRate>();
  for (const m of battles(matches)) {
    for (const side of [m.a_id!, m.b_id!]) {
      const types = new Set((team.get(`${m.tournament_id}:${side}`) || []).flatMap((id) => dex[id]?.types || []));
      for (const tp of types) {
        const r = acc.get(tp) || { type: tp, played: 0, wins: 0 };
        r.played++; if (m.winner_id === side) r.wins++;
        acc.set(tp, r);
      }
    }
  }
  return [...acc.values()].sort((a, b) => b.wins / b.played - a.wins / a.played || b.played - a.played);
}

export type Rivalry = { a: string; b: string; total: number; aw: number; bw: number };
/** Pares que mais se enfrentaram. */
export function rivalries(matches: Decided[]): Rivalry[] {
  const acc = new Map<string, Rivalry>();
  for (const m of battles(matches)) {
    const [a, b] = [m.a_id!, m.b_id!].sort();
    const r = acc.get(`${a}:${b}`) || { a, b, total: 0, aw: 0, bw: 0 };
    r.total++; if (m.winner_id === a) r.aw++; else r.bw++;
    acc.set(`${a}:${b}`, r);
  }
  return [...acc.values()].sort((x, y) => y.total - x.total || Math.abs(x.aw - x.bw) - Math.abs(y.aw - y.bw));
}

export type Opponent = { id: string; wins: number; losses: number };
/** Retrospecto contra cada adversário. */
export function opponents(id: string, matches: Decided[]): Opponent[] {
  const acc = new Map<string, Opponent>();
  for (const m of battles(matches)) {
    if (m.a_id !== id && m.b_id !== id) continue;
    const o = m.a_id === id ? m.b_id! : m.a_id!;
    const r = acc.get(o) || { id: o, wins: 0, losses: 0 };
    if (m.winner_id === id) r.wins++; else r.losses++;
    acc.set(o, r);
  }
  return [...acc.values()];
}
/** Carrasco: quem mais venceu o treinador (desempate: quem ele menos venceu). */
export const nemesis = (id: string, ms: Decided[]) => opponents(id, ms).filter((o) => o.losses > 0).sort((a, b) => b.losses - a.losses || a.wins - b.wins)[0] ?? null;
/** Freguês: quem o treinador mais venceu. */
export const victim = (id: string, ms: Decided[]) => opponents(id, ms).filter((o) => o.wins > 0).sort((a, b) => b.wins - a.wins || a.losses - b.losses)[0] ?? null;

/** Vitórias e derrotas do treinador em cada torneio, na ordem dos torneios. */
export function perTournament(id: string, matches: Decided[], tours: Pick<Tournament, "id" | "name" | "created_at">[]) {
  const mine = decided(matches).filter((m) => m.a_id === id || m.b_id === id);
  return [...tours].sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((t) => { const ms = mine.filter((m) => m.tournament_id === t.id); return { id: t.id, name: t.name, wins: ms.filter((m) => m.winner_id === id).length, losses: ms.filter((m) => m.winner_id !== id).length }; })
    .filter((r) => r.wins + r.losses > 0);
}

// ------------------------------------------------------------------ bolão
export type PredRow = { id: string; hits: number; total: number; pending: number };
/** Placar do bolão: acerto = palpite igual ao vencedor. Partidas sem resultado contam como pendentes. */
export function predictionTable(preds: Pick<Prediction, "match_id" | "trainer_id" | "pick">[], matches: (Pick<Match, "id" | "winner_id"> & { walkover?: boolean })[]): PredRow[] {
  // W.O. anula os palpites da partida: não houve batalha
  const win = new Map(matches.filter((m) => !m.walkover).map((m) => [m.id, m.winner_id]));
  const acc = new Map<string, PredRow>();
  for (const p of preds) {
    if (!win.has(p.match_id)) continue;
    const r = acc.get(p.trainer_id) || { id: p.trainer_id, hits: 0, total: 0, pending: 0 };
    const w = win.get(p.match_id);
    if (!w) r.pending++; else { r.total++; if (w === p.pick) r.hits++; }
    acc.set(p.trainer_id, r);
  }
  return [...acc.values()].sort((a, b) => b.hits - a.hits || (b.total ? b.hits / b.total : 0) - (a.total ? a.hits / a.total : 0) || a.total - b.total);
}

// ------------------------------------------------------------------ draft (banir/escolher antes da partida)
export type DraftMode = "team" | "open";
export type Side = "a" | "b";
export type DraftStep = { s: Side; k: "ban" | "pick" };
/** t = de qual time o Pokémon sai (no modo livre é o próprio lado). Sem `m`: ban perdido porque acabou o tempo; `auto`: feito pelo cronômetro. */
export type DraftAction = DraftStep & { m?: string; t: Side; auto?: boolean };
export type Draft = {
  match_id: string; tournament_id: string; mode: DraftMode; steps: DraftStep[]; actions: DraftAction[];
  status: "open" | "done"; created_at: string; updated_at: string;
};
export const otherSide = (s: Side): Side => (s === "a" ? "b" : "a");

/** Ordem das ações (a mesma que o banco monta em private.draft_steps): bans alternados; picks alternados no modo time e em cobra (A, B, B, A…) no livre. */
export function draftSteps(mode: DraftMode, bans: number, picks: number): DraftStep[] {
  const s: DraftStep[] = [];
  for (let i = 0; i < bans; i++) s.push({ s: "a", k: "ban" }, { s: "b", k: "ban" });
  if (mode === "team") for (let i = 0; i < picks; i++) s.push({ s: "a", k: "pick" }, { s: "b", k: "pick" });
  else for (let i = 0; i < 2 * picks; i++) s.push({ s: i % 4 === 0 || i % 4 === 3 ? "a" : "b", k: "pick" });
  return s;
}

export type DraftView = {
  next: DraftStep | null; idx: number;
  /** quem cada lado leva para a partida (parcial enquanto o draft não acaba) */
  lineup: Record<Side, string[]>;
  picks: Record<Side, string[]>;
  /** banimentos feitos POR cada lado */
  bansBy: Record<Side, string[]>;
  /** Pokémon que já não podem ser usados, por time de onde saem (no modo livre valem para os dois) */
  taken: Record<Side, Set<string>>;
  /** de qual time sai o Pokémon da próxima ação */
  target: Side | null;
  /** candidatos da próxima ação no modo time; null no modo livre (vale a Pokédex menos `taken`) */
  pool: string[] | null;
};
export function draftView(d: Pick<Draft, "mode" | "steps" | "actions">, teams: Record<Side, string[]>): DraftView {
  const idx = d.actions.length;
  const next = d.steps[idx] ?? null;
  const picks: Record<Side, string[]> = { a: [], b: [] }, bansBy: Record<Side, string[]> = { a: [], b: [] };
  const taken: Record<Side, Set<string>> = { a: new Set(), b: new Set() };
  for (const x of d.actions) {
    if (!x.m) continue; // ban perdido no tempo
    (x.k === "pick" ? picks : bansBy)[x.s].push(x.m);
    if (d.mode === "team") taken[x.t].add(x.m); else { taken.a.add(x.m); taken.b.add(x.m); }
  }
  const hasPicks = d.steps.some((x) => x.k === "pick");
  const lineup = d.mode === "open" || hasPicks ? picks : { a: teams.a.filter((m) => !bansBy.b.includes(m)), b: teams.b.filter((m) => !bansBy.a.includes(m)) };
  const target = next ? (d.mode === "team" && next.k === "ban" ? otherSide(next.s) : next.s) : null;
  const pool = next && target && d.mode === "team" ? teams[target].filter((m) => !taken[target].has(m)) : null;
  return { next, idx, lineup, picks, bansBy, taken, target, pool };
}

// ------------------------------------------------------------------ hall da fama
type Played = Decided & { played_at: string | null };
export type Streak = { id: string; best: number; current: number; from: string | null; to: string | null };
/** Maior sequência de vitórias seguidas de cada treinador, em ordem de data (W.O. conta como vitória). */
export function winStreaks(matches: Played[]): Streak[] {
  const ms = decided(matches).filter((m) => m.played_at).sort((a, b) => a.played_at!.localeCompare(b.played_at!));
  const acc = new Map<string, Streak>();
  const start = new Map<string, string | null>();
  for (const m of ms) for (const id of [m.a_id!, m.b_id!]) {
    const r = acc.get(id) || { id, best: 0, current: 0, from: null, to: null };
    if (m.winner_id === id) {
      if (r.current === 0) start.set(id, m.played_at);
      r.current++;
      if (r.current > r.best) { r.best = r.current; r.from = start.get(id) ?? null; r.to = m.played_at; }
    } else r.current = 0;
    acc.set(id, r);
  }
  return [...acc.values()].sort((a, b) => b.best - a.best || b.current - a.current);
}

export type Medals = { id: string; gold: number; silver: number; bronze: number; seasons: number };
/** Quadro de medalhas: títulos de temporada, depois ouro, prata e bronze dos torneios encerrados. */
export function medalTable(tours: Pick<Tournament, "status" | "winner_id" | "runner_up_id" | "third_id">[], seasons: Pick<Season, "champion_id" | "ends_on">[]): Medals[] {
  const acc = new Map<string, Medals>();
  const get = (id: string) => { let r = acc.get(id); if (!r) { r = { id, gold: 0, silver: 0, bronze: 0, seasons: 0 }; acc.set(id, r); } return r; };
  for (const t of tours) {
    if (t.status !== "finished") continue;
    if (t.winner_id) get(t.winner_id).gold++;
    if (t.runner_up_id) get(t.runner_up_id).silver++;
    if (t.third_id) get(t.third_id).bronze++;
  }
  for (const s of seasons) if (s.ends_on && s.champion_id) get(s.champion_id).seasons++;
  return [...acc.values()].sort((a, b) => b.seasons - a.seasons || b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze);
}

/** Torneios vencidos sem perder nenhuma partida. */
export function perfectRuns(tours: Pick<Tournament, "id" | "name" | "status" | "winner_id">[], matches: Decided[]) {
  const ms = decided(matches);
  return tours.filter((t) => {
    if (t.status !== "finished" || !t.winner_id) return false;
    const mine = ms.filter((m) => m.tournament_id === t.id && (m.a_id === t.winner_id || m.b_id === t.winner_id));
    return mine.length > 0 && mine.every((m) => m.winner_id === t.winner_id);
  }).map((t) => ({ tournament: t.id, name: t.name, id: t.winner_id! }));
}

/** Quem tem o maior valor (empates juntos); null se ninguém passou de 0. */
export function leaders<T>(rows: T[], val: (r: T) => number): { value: number; rows: T[] } | null {
  let best = 0;
  let out: T[] = [];
  for (const r of rows) {
    const v = val(r);
    if (v > best) { best = v; out = [r]; } else if (v === best && v > 0) out.push(r);
  }
  return best > 0 ? { value: best, rows: out } : null;
}

// ------------------------------------------------------------------ retrospectiva da temporada
export type Recap = {
  tournaments: number; gold: number; silver: number; bronze: number; titles: string[];
  wins: number; losses: number; walkovers: number; rate: number; best: number;
  nemesis: { id: string; n: number } | null; victim: { id: string; n: number } | null; rival: { id: string; n: number } | null;
  topMon: { id: string; n: number } | null; challenges: number; challengePts: number; hits: number; picks: number;
};
/** Os números de um treinador numa temporada (ou em todas, com `seasonId` null). */
export function seasonRecap(id: string, seasonId: string | null, d: {
  tours: Pick<Tournament, "id" | "name" | "season_id" | "status" | "winner_id" | "runner_up_id" | "third_id">[];
  parts: Participation[]; matches: (Played & Pick<Match, "id">)[]; completions: Pick<Completion, "challenge_id" | "trainer_id">[];
  challenges: Pick<Challenge, "id" | "season_id" | "points">[]; preds: Pick<Prediction, "match_id" | "trainer_id" | "pick">[];
}): Recap {
  const ts = d.tours.filter((t) => seasonId === null || t.season_id === seasonId), tid = new Set(ts.map((t) => t.id));
  const mine = decided(d.matches).filter((m) => tid.has(m.tournament_id) && (m.a_id === id || m.b_id === id));
  const fin = ts.filter((t) => t.status === "finished");
  const wins = mine.filter((m) => m.winner_id === id).length;
  const best = winStreaks(mine).find((s) => s.id === id)?.best ?? 0;
  const nem = nemesis(id, mine), vic = victim(id, mine);
  const rival = opponents(id, mine).map((o) => ({ id: o.id, n: o.wins + o.losses })).sort((a, b) => b.n - a.n)[0] ?? null;
  const used = new Map<string, number>();
  d.parts.filter((p) => p.trainer_id === id && tid.has(p.tournament_id)).forEach((p) => p.team.forEach((mon) => used.set(mon, (used.get(mon) || 0) + 1)));
  const top = [...used.entries()].sort((a, b) => b[1] - a[1])[0];
  const chs = new Map(d.challenges.filter((c) => seasonId === null || c.season_id === seasonId).map((c) => [c.id, c.points]));
  const done = d.completions.filter((c) => c.trainer_id === id && chs.has(c.challenge_id));
  const won = new Map(d.matches.filter((m) => tid.has(m.tournament_id) && m.winner_id && !m.walkover).map((m) => [m.id, m.winner_id]));
  const myPicks = d.preds.filter((p) => p.trainer_id === id && won.has(p.match_id));
  return {
    tournaments: d.parts.filter((p) => p.trainer_id === id && tid.has(p.tournament_id)).length,
    gold: fin.filter((t) => t.winner_id === id).length, silver: fin.filter((t) => t.runner_up_id === id).length, bronze: fin.filter((t) => t.third_id === id).length,
    titles: fin.filter((t) => t.winner_id === id).map((t) => t.name),
    wins, losses: mine.length - wins, walkovers: mine.filter((m) => m.walkover && m.winner_id === id).length,
    rate: mine.length ? Math.round((wins / mine.length) * 100) : 0, best,
    nemesis: nem ? { id: nem.id, n: nem.losses } : null, victim: vic ? { id: vic.id, n: vic.wins } : null, rival: rival && rival.n > 1 ? rival : null,
    topMon: top ? { id: top[0], n: top[1] } : null,
    challenges: done.length, challengePts: done.reduce((s, c) => s + (chs.get(c.challenge_id) || 0), 0),
    hits: myPicks.filter((p) => p.pick === won.get(p.match_id)).length, picks: myPicks.length,
  };
}
