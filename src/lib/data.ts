// Carregamento dos JSON gerados por scripts/build-data.mjs (em public/data), com cache em memória.
// meta.json é sempre revalidado; a data do build dele vira "?v=" nos outros arquivos,
// então o navegador nunca mistura dados de versões diferentes.
import { useEffect, useState } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Any = any;
export type Mon = {
  id: string; num: number; name: string; types: string[]; impl?: number; icon?: number;
  stats?: number[]; bst?: number; gen?: number; labels?: string[]; ab?: string[]; [k: string]: Any;
};
export type Meta = {
  kind: string; builtAt: string; packName?: string; packVersion?: string; packUrl?: string; cobblemonVersion?: string;
  minecraft?: string; ref?: string; counts?: Record<string, number>; assetCredits?: { name: string; url: string; license: string; licenseUrl: string }[];
};

/** Caminho absoluto para arquivos de public/ (os JSON guardam caminhos relativos como "img/icons/x.png"). */
export const asset = (u?: string | null) => (!u ? "" : /^(https?:)?\/\//.test(u) || u.startsWith("/") || u.startsWith("data:") ? u : "/" + u);

const cache = new Map<string, Promise<Any>>();

const metaPromise: Promise<Meta> = fetch("/data/meta.json", { cache: "no-cache" }).then((r) => {
  if (!r.ok) throw new Error(`Falha ao carregar meta (${r.status})`);
  return r.json();
});

export function load<T = Any>(name: string): Promise<T> {
  if (name === "meta") return metaPromise as Promise<T>;
  if (!cache.has(name)) {
    cache.set(name, metaPromise
      .then((m) => fetch(`/data/${name}.json?v=${encodeURIComponent(m.builtAt)}`))
      .then((r) => {
        if (!r.ok) throw new Error(`Falha ao carregar ${name} (${r.status})`);
        return r.json();
      })
      .catch((e) => { cache.delete(name); throw e; }));
  }
  return cache.get(name)!;
}

export const getDex = () => load<Mon[]>("pokedex");
export const getMisc = () => load("misc");
export const getMoves = () => load<Record<string, Any>>("moves");
export const getAbilities = () => load<Record<string, Any>>("abilities");
export const getItems = () => load<Record<string, Any>>("items");
export const getBiomes = () => load("biomes");
export const getSpawns = () => load<Any[]>("spawns");
export const getLearners = () => load("move-learners");
export const getPokemon = (id: string) => load(`pokemon/${id}`);
export const getMeta = () => load<Meta>("meta");
export const getStructures = () => load<Any[]>("structures");
export const getBerries = () => load<Any[]>("berries");
export const getFossils = () => load<Any[]>("fossils");

let stMap: Promise<Record<string, Any>> | null = null;
export const structById = () => (stMap ||= getStructures().then((l) => Object.fromEntries(l.map((s) => [s.id, s]))));
let dexMap: Promise<Record<string, Mon>> | null = null;
export const dexById = () => (dexMap ||= getDex().then((l) => Object.fromEntries(l.map((p) => [p.id, p]))));

/** Contexto usado pelos formatadores (nomes de itens, golpes, biomas, estruturas, Pokémon). */
export type Ctx = { items?: Record<string, Any>; moves?: Record<string, Any>; biomes?: Any; structures?: Record<string, Any>; dex?: Record<string, Mon> };
export async function loadCtx(parts: (keyof Ctx)[]): Promise<Ctx> {
  const get: Record<keyof Ctx, () => Promise<Any>> = { items: getItems, moves: getMoves, biomes: getBiomes, structures: structById, dex: dexById };
  const vals = await Promise.all(parts.map((p) => get[p]().catch(() => undefined)));
  return Object.fromEntries(parts.map((p, i) => [p, vals[i]]));
}

/** Estado de uma promessa: { data, error, loading }. deps controlam quando recarregar. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<{ data?: T; error?: Error; loading: boolean }>({ loading: true });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    fn().then((data) => alive && setState({ data, loading: false }), (error) => alive && setState({ error, loading: false }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
