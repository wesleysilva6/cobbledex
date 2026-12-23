// Utilidades do lado do servidor (middleware de prévias e imagem OG). Arquivos com "_" em /api não viram rota.
const SB_URL = process.env.VITE_SUPABASE_URL || "";
const SB_KEY = process.env.VITE_SUPABASE_ANON_KEY || "";

/** Leitura pública no Supabase (mesmas regras de RLS do site). */
export async function sb<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: { apikey: SB_KEY, "content-type": "application/json", accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`supabase ${r.status}`);
  return r.json() as Promise<T>;
}

export type Trainer = { id: string; name: string; photo_url: string | null; types: string[]; favorite_pokemon: string | null };
export type Tournament = {
  id: string; name: string; status: string; format: string; best_of: number; season_id: string | null;
  winner_id: string | null; runner_up_id: string | null; third_id: string | null; prizes: { place: number; prize: string }[];
};
export type RankRow = Trainer & { titles: number; runner_ups: number; thirds: number; wins: number; losses: number; points: number; tournaments: number };
export type Match = { a_id: string | null; b_id: string | null; winner_id: string | null; a_score: number; b_score: number; is_bye: boolean };

export type Pred = { match_id: string; trainer_id: string; pick: string };
export type DraftRow = { match_id: string; mode: string; status: string; actions: { s: string; k: string; m?: string; t: string }[] };

/** Títulos por treinador (torneios encerrados): campeão, vice e 3º. */
export async function medalLeaders() {
  const ts = await sb<{ winner_id: string | null; runner_up_id: string | null; third_id: string | null }[]>("tournaments?status=eq.finished&select=winner_id,runner_up_id,third_id");
  const m = new Map<string, { id: string; gold: number; silver: number; bronze: number }>();
  const add = (id: string | null, k: "gold" | "silver" | "bronze") => { if (!id) return; const r = m.get(id) ?? { id, gold: 0, silver: 0, bronze: 0 }; r[k]++; m.set(id, r); };
  for (const t of ts) { add(t.winner_id, "gold"); add(t.runner_up_id, "silver"); add(t.third_id, "bronze"); }
  return { finished: ts.length, rows: [...m.values()].sort((a, b) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze) };
}
/** Acertos no bolão (W.O. anula os palpites). */
export async function bolaoLeaders() {
  const [preds, ms] = await Promise.all([sb<Pred[]>("predictions?select=match_id,trainer_id,pick"), sb<{ id: string; winner_id: string | null; walkover: boolean }[]>("matches?winner_id=not.is.null&select=id,winner_id,walkover")]);
  const win = new Map(ms.filter((x) => !x.walkover).map((x) => [x.id, x.winner_id]));
  const m = new Map<string, { id: string; hits: number; total: number }>();
  for (const p of preds) { if (!win.has(p.match_id)) continue; const r = m.get(p.trainer_id) ?? { id: p.trainer_id, hits: 0, total: 0 }; r.total++; if (win.get(p.match_id) === p.pick) r.hits++; m.set(p.trainer_id, r); }
  return [...m.values()].sort((a, b) => b.hits - a.hits || a.total - b.total);
}
/** Pokémon mais escalados nos times dos torneios. */
export async function usageTop(n = 6) {
  const ps = await sb<{ team: string[] }[]>("tournament_participants?select=team");
  const c = new Map<string, number>();
  for (const p of ps) for (const x of p.team || []) c.set(x, (c.get(x) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}
/** Escalados de cada lado no draft. */
export const draftLineup = (d: DraftRow, side: string) => d.actions.filter((x) => x.k === "pick" && x.m && x.t === side).map((x) => x.m!);

export type ChallengeRow = { id: string; title: string; description: string | null; points: number; starts_on: string; ends_on: string | null; params: Record<string, unknown> };
/** Desafio valendo agora (o mais recente ainda aberto). */
export async function currentChallenge() {
  const today = new Date().toISOString().slice(0, 10);
  const rows = await sb<ChallengeRow[]>(`challenges?or=(ends_on.is.null,ends_on.gte.${today})&order=starts_on.desc&limit=1&select=id,title,description,points,starts_on,ends_on,params`);
  return rows[0] ?? null;
}

export const sortRanking = (rows: RankRow[]) => [...rows].sort((a, b) => b.points - a.points || b.titles - a.titles || b.runner_ups - a.runner_ups || b.wins - a.wins || a.losses - b.losses || a.name.localeCompare(b.name));

export const TYPE_PT: Record<string, string> = {
  normal: "Normal", fire: "Fogo", water: "Água", electric: "Elétrico", grass: "Planta", ice: "Gelo", fighting: "Lutador", poison: "Venenoso", ground: "Terrestre",
  flying: "Voador", psychic: "Psíquico", bug: "Inseto", rock: "Pedra", ghost: "Fantasma", dragon: "Dragão", dark: "Sombrio", steel: "Aço", fairy: "Fada",
};
export const TYPE_COLOR: Record<string, string> = {
  normal: "#a8a77a", fire: "#ee8130", water: "#6390f0", electric: "#f7d02c", grass: "#7ac74c", ice: "#96d9d6", fighting: "#c22e28", poison: "#a33ea1", ground: "#e2bf65",
  flying: "#a98ff3", psychic: "#f95587", bug: "#a6b91a", rock: "#b6a136", ghost: "#735797", dragon: "#6f35fc", dark: "#705746", steel: "#b7b7ce", fairy: "#d685ad",
};
export const FORMAT_PT: Record<string, string> = { elimination: "Mata-mata", league: "Pontos corridos", groups: "Grupos + mata-mata" };
export const STATUS_PT: Record<string, string> = { draft: "Inscrições abertas", running: "Em andamento", finished: "Encerrado" };
export const monName = (id: string) => id.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export const uuid = (s: string | null | undefined) => (s && /^[0-9a-f-]{36}$/i.test(s) ? s : null);
