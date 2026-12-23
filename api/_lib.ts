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
