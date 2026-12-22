// Carregamento dos JSON gerados por scripts/build-data.mjs, com cache em memória.
// meta.json é sempre revalidado; a data do build dele vira "?v=" nos outros arquivos,
// então o navegador nunca mistura dados de versões diferentes.
const cache = new Map();

const metaPromise = fetch("data/meta.json", { cache: "no-cache" }).then((r) => {
  if (!r.ok) throw new Error(`Falha ao carregar meta (${r.status})`);
  return r.json();
});

export function load(name) {
  if (name === "meta") return metaPromise;
  if (!cache.has(name)) {
    cache.set(name, metaPromise
      .then((m) => fetch(`data/${name}.json?v=${encodeURIComponent(m.builtAt)}`))
      .then((r) => {
        if (!r.ok) throw new Error(`Falha ao carregar ${name} (${r.status})`);
        return r.json();
      })
      .catch((e) => { cache.delete(name); throw e; }));
  }
  return cache.get(name);
}

export const getDex = () => load("pokedex");
export const getMisc = () => load("misc");
export const getMoves = () => load("moves");
export const getAbilities = () => load("abilities");
export const getItems = () => load("items");
export const getBiomes = () => load("biomes");
export const getSpawns = () => load("spawns");
export const getLearners = () => load("move-learners");
export const getPokemon = (id) => load(`pokemon/${id}`);
export const getMeta = () => load("meta");

export const getStructures = () => load("structures");
let stMap = null;
export async function structById() {
  if (!stMap) stMap = Object.fromEntries((await getStructures()).map((s) => [s.id, s]));
  return stMap;
}

let dexMap = null;
export async function dexById() {
  if (!dexMap) dexMap = Object.fromEntries((await getDex()).map((p) => [p.id, p]));
  return dexMap;
}
