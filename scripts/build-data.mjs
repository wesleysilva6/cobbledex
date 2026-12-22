#!/usr/bin/env node
/**
 * Gera os arquivos JSON do site.
 *
 * Fonte padrão: o modpack COBBLEVERSE no Modrinth. O script baixa o .mrpack, o jar do Cobblemon,
 * os addons relevantes (Mega Showdown etc.) e os datapacks do pack, e empilha tudo na mesma ordem
 * do jogo (mod base → addons → datapacks). Nada precisa estar instalado.
 *
 * Uso:
 *   node scripts/build-data.mjs                         # COBBLEVERSE, versão mais recente
 *   PACK_VERSION=1.8.0 node scripts/build-data.mjs      # outra versão do modpack
 *   MODRINTH_PACK=outro-slug node scripts/build-data.mjs  # outro modpack do Modrinth
 *   DATA_SOURCE=gitlab COBBLEMON_REF=main node scripts/build-data.mjs  # só o Cobblemon puro (GitLab)
 *
 * Sem dependências: só Node 18+ (e git, no modo gitlab).
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { loadModrinthPack, loadGitlab, readZip } from "./lib/sources.mjs";
import { buildLooks } from "./lib/looks.mjs";
import { assetAllowed, ASSET_CREDITS, ALL_CREDITS, PUBLIC } from "./lib/licenses.mjs";
import { buildStructures } from "./lib/structures.mjs";
import { buildSummons, buildItemIcons, buildItemSources } from "./lib/extras.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// o site (Vite) serve tudo de public/: dados em public/data, imagens em public/img
const PUB = path.join(ROOT, "public");
const OUT = path.join(PUB, "data");
const CACHE = path.join(ROOT, ".cache");
const SOURCE = process.env.DATA_SOURCE || "modrinth";
// mods do pack que podem trazer espécies, spawns ou traduções
const MOD_FILTER = new RegExp(process.env.MOD_FILTER || "cobble|mon|mega|showdown|legend|tmcraft|pokeblock|raid|rct|zamega|poke", "i");
// namespaces cujos itens entram na lista de itens do site
const ITEM_NS = (process.env.ITEM_NS || "cobblemon,mega_showdown,zamega,lumymon,cobblecuisine").split(",");

let V; // sistema de arquivos em camadas (preenchido em main)

// ---------------------------------------------------------------- utilitários
/** Arquivos JSON de uma pasta de dados em qualquer namespace: data/<ns>/<pasta>/... */
const dataFiles = (folder) => V.list(new RegExp(`^data/[^/]+/${folder}/.+\\.json$`));
const baseName = (p) => path.posix.basename(p, ".json");
const toId = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
const fmt = (s) => (s == null ? s : String(s).replace(/§./g, "").trim() || undefined);
const pretty = (s) => String(s).replace(/^#?[a-z0-9_.-]+:/, "").replace(/[/_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const write = (name, obj) => {
  const f = path.join(OUT, name);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(obj));
  return fs.statSync(f).size;
};
const clean = (o) => {
  if (Array.isArray(o)) return o.map(clean);
  if (o && typeof o === "object") {
    const r = {};
    for (const [k, v] of Object.entries(o)) {
      if (v === undefined || v === null) continue;
      if (Array.isArray(v) && v.length === 0) continue;
      r[k] = clean(v);
    }
    return r;
  }
  return o;
};

// ---------------------------------------------------------------- traduções
function loadLang() {
  // junta as traduções de todas as camadas (Cobblemon, addons, resourcepacks do pack)
  const merge = (code) => Object.assign({}, ...V.list(new RegExp(`^assets/[^/]+/lang/${code}\\.json$`)).flatMap((p) => V.allJSON(p)));
  // a tradução oficial tem alguns "Poke├mon" (erro de codificação): corrige
  const fix = (o) => { for (const k in o) if (typeof o[k] === "string" && o[k].includes("├")) o[k] = o[k].replace(/Poke├/g, "Poké").replace(/├⌐/g, "é"); return o; };
  const pt = fix(merge("pt_br"));
  const en = merge("en_us");
  return {
    t: (key, fallback) => pt[key] ?? en[key] ?? fallback,
    en: (key, fallback) => en[key] ?? fallback,
    pt, enAll: en,
  };
}

// ---------------------------------------------------------------- showdown (golpes, habilidades, naturezas, tipos)
function loadShowdown() {
  const tmp = path.join(CACHE, "showdown");
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(path.join(tmp, "data"), { recursive: true });
  const zipBuf = V.read("data/cobblemon/showdown.zip");
  if (!zipBuf) throw new Error("showdown.zip não encontrado no Cobblemon");
  const zip = readZip(zipBuf);
  for (const f of ["moves.js", "abilities.js", "items.js", "natures.js", "typechart.js"]) fs.writeFileSync(path.join(tmp, "data", f), zip.get(`data/${f}`)());
  const req = createRequire(import.meta.url);
  const load = (f, key) => req(path.join(tmp, "data", f))[key];
  return {
    Moves: load("moves.js", "Moves"),
    Abilities: load("abilities.js", "Abilities"),
    Items: load("items.js", "Items"),
    Natures: load("natures.js", "Natures"),
    TypeChart: load("typechart.js", "TypeChart"),
  };
}

// ---------------------------------------------------------------- biomas
const VANILLA_TAGS = {
  "minecraft:is_ocean": ["ocean", "deep_ocean", "cold_ocean", "deep_cold_ocean", "frozen_ocean", "deep_frozen_ocean", "lukewarm_ocean", "deep_lukewarm_ocean", "warm_ocean"],
  "minecraft:is_deep_ocean": ["deep_ocean", "deep_cold_ocean", "deep_frozen_ocean", "deep_lukewarm_ocean"],
  "minecraft:is_beach": ["beach", "snowy_beach"],
  "minecraft:is_river": ["river", "frozen_river"],
  "minecraft:is_mountain": ["meadow", "frozen_peaks", "jagged_peaks", "stony_peaks", "snowy_slopes", "cherry_grove"],
  "minecraft:is_badlands": ["badlands", "eroded_badlands", "wooded_badlands"],
  "minecraft:is_hill": ["windswept_hills", "windswept_forest", "windswept_gravelly_hills"],
  "minecraft:is_taiga": ["taiga", "snowy_taiga", "old_growth_pine_taiga", "old_growth_spruce_taiga"],
  "minecraft:is_jungle": ["jungle", "bamboo_jungle", "sparse_jungle"],
  "minecraft:is_forest": ["forest", "flower_forest", "birch_forest", "old_growth_birch_forest", "dark_forest", "grove", "pale_garden"],
  "minecraft:is_savanna": ["savanna", "savanna_plateau", "windswept_savanna"],
  "minecraft:is_nether": ["nether_wastes", "soul_sand_valley", "crimson_forest", "warped_forest", "basalt_deltas"],
  "minecraft:is_end": ["the_end", "end_highlands", "end_midlands", "small_end_islands", "end_barrens"],
  "minecraft:is_overworld": [], // preenchido abaixo
};
const OVERWORLD = ["plains", "sunflower_plains", "snowy_plains", "ice_spikes", "desert", "swamp", "mangrove_swamp", "forest", "flower_forest", "birch_forest", "dark_forest", "pale_garden", "old_growth_birch_forest", "old_growth_pine_taiga", "old_growth_spruce_taiga", "taiga", "snowy_taiga", "savanna", "savanna_plateau", "windswept_hills", "windswept_gravelly_hills", "windswept_forest", "windswept_savanna", "jungle", "sparse_jungle", "bamboo_jungle", "badlands", "eroded_badlands", "wooded_badlands", "meadow", "cherry_grove", "grove", "snowy_slopes", "frozen_peaks", "jagged_peaks", "stony_peaks", "river", "frozen_river", "beach", "snowy_beach", "stony_shore", "warm_ocean", "lukewarm_ocean", "deep_lukewarm_ocean", "ocean", "deep_ocean", "cold_ocean", "deep_cold_ocean", "frozen_ocean", "deep_frozen_ocean", "mushroom_fields", "dripstone_caves", "lush_caves", "deep_dark"];
VANILLA_TAGS["minecraft:is_overworld"] = OVERWORLD;

const BIOME_PT = {
  plains: "Planícies", sunflower_plains: "Planícies de Girassóis", snowy_plains: "Planícies Nevadas", ice_spikes: "Picos de Gelo",
  desert: "Deserto", swamp: "Pântano", mangrove_swamp: "Manguezal", forest: "Floresta", flower_forest: "Floresta Florida",
  birch_forest: "Floresta de Bétulas", dark_forest: "Floresta Escura", pale_garden: "Jardim Pálido",
  old_growth_birch_forest: "Floresta de Bétulas Antiga", old_growth_pine_taiga: "Taiga de Pinheiros Antiga",
  old_growth_spruce_taiga: "Taiga de Abetos Antiga", taiga: "Taiga", snowy_taiga: "Taiga Nevada", savanna: "Savana",
  savanna_plateau: "Planalto da Savana", windswept_hills: "Colinas Ventosas", windswept_gravelly_hills: "Colinas Ventosas de Cascalho",
  windswept_forest: "Floresta Ventosa", windswept_savanna: "Savana Ventosa", jungle: "Selva", sparse_jungle: "Selva Esparsa",
  bamboo_jungle: "Selva de Bambu", badlands: "Badlands", eroded_badlands: "Badlands Erodidas", wooded_badlands: "Badlands Arborizadas",
  meadow: "Prado", cherry_grove: "Bosque de Cerejeiras", grove: "Bosque", snowy_slopes: "Encostas Nevadas", frozen_peaks: "Picos Congelados",
  jagged_peaks: "Picos Irregulares", stony_peaks: "Picos Pedregosos", river: "Rio", frozen_river: "Rio Congelado", beach: "Praia",
  snowy_beach: "Praia Nevada", stony_shore: "Costa Pedregosa", warm_ocean: "Oceano Quente", lukewarm_ocean: "Oceano Morno",
  deep_lukewarm_ocean: "Oceano Morno Profundo", ocean: "Oceano", deep_ocean: "Oceano Profundo", cold_ocean: "Oceano Frio",
  deep_cold_ocean: "Oceano Frio Profundo", frozen_ocean: "Oceano Congelado", deep_frozen_ocean: "Oceano Congelado Profundo",
  mushroom_fields: "Campos de Cogumelos", dripstone_caves: "Cavernas de Espeleotemas", lush_caves: "Cavernas Exuberantes",
  deep_dark: "Escuridão Profunda", nether_wastes: "Terras Devastadas do Nether", soul_sand_valley: "Vale de Areia das Almas",
  crimson_forest: "Floresta Carmesim", warped_forest: "Floresta Distorcida", basalt_deltas: "Deltas de Basalto",
  the_end: "O End", end_highlands: "Planaltos do End", end_midlands: "Terras Médias do End", small_end_islands: "Ilhas Pequenas do End",
  end_barrens: "Terras Áridas do End",
};

const TAG_PT = {
  is_arid: "Árido", is_badlands: "Badlands", is_bamboo: "Bambu", is_beach: "Praia", is_cave: "Caverna", is_cherry_blossom: "Cerejeiras",
  is_cold: "Frio", is_cold_ocean: "Oceano Frio", is_coast: "Costa", is_deep_dark: "Escuridão Profunda", is_deep_ocean: "Oceano Profundo",
  is_desert: "Deserto", is_dripstone: "Espeleotemas", is_end: "End", is_floral: "Floral", is_forest: "Floresta", is_freezing: "Congelante",
  is_frozen_ocean: "Oceano Congelado", is_glacial: "Glacial", is_grassland: "Campos", is_highlands: "Planaltos", is_hills: "Colinas",
  is_icy: "Gelado", is_island: "Ilha", is_jungle: "Selva", is_lukewarm_ocean: "Oceano Morno", is_lush: "Exuberante",
  is_magical: "Mágico", is_mountain: "Montanha", is_mushroom: "Cogumelos", is_nether: "Nether", "nether/is_basalt": "Nether: Basalto", "nether/is_crimson": "Nether: Carmesim", "nether/is_desert": "Nether: Deserto", "nether/is_forest": "Nether: Floresta", "nether/is_frozen": "Nether: Congelado", "nether/is_fungus": "Nether: Fungos", "nether/is_mountain": "Nether: Montanha", "nether/is_overgrowth": "Nether: Vegetação", "nether/is_quartz": "Nether: Quartzo", "nether/is_soul_fire": "Nether: Fogo das Almas", "nether/is_soul_sand": "Nether: Areia das Almas", "nether/is_toxic": "Nether: Tóxico", "nether/is_volcanic": "Nether: Vulcânico", "nether/is_warped": "Nether: Distorcido", "nether/is_wasteland": "Nether: Devastado", is_cold_and_temperate_ocean: "Oceano Frio/Temperado", is_freshwater: "Água Doce", is_lukewarm_and_temperate_ocean: "Oceano Morno/Temperado", is_mirage_island: "Ilha Miragem", is_snowy_plains: "Planícies Nevadas", is_stony_beach: "Praia Pedregosa", is_temperate_ocean: "Oceano Temperado", "has_block/mud": "Com Lama", is_nether_basalt: "Nether: Basalto",
  is_nether_crimson: "Nether: Carmesim", is_nether_desert: "Nether: Deserto", is_nether_forest: "Nether: Floresta",
  is_nether_frozen: "Nether: Congelado", is_nether_fungus: "Nether: Fungos", is_nether_mountain: "Nether: Montanha",
  is_nether_overgrowth: "Nether: Vegetação", is_nether_quartz: "Nether: Quartzo", is_nether_soul_fire: "Nether: Fogo das Almas",
  is_nether_soul_sand: "Nether: Areia das Almas", is_nether_toxic: "Nether: Tóxico", is_nether_volcanic: "Nether: Vulcânico",
  is_nether_warped: "Nether: Distorcido", is_nether_wasteland: "Nether: Devastado", is_ocean: "Oceano", is_overworld: "Superfície (Overworld)",
  is_peak: "Pico", is_plains: "Planícies", is_plateau: "Planalto", is_river: "Rio", is_sandy: "Arenoso", is_savanna: "Savana",
  is_shrubland: "Arbustos", is_sky: "Céu", is_snowy: "Nevado", is_snowy_forest: "Floresta Nevada", is_snowy_taiga: "Taiga Nevada",
  is_spooky: "Assustador", is_swamp: "Pântano", is_taiga: "Taiga", is_temperate: "Temperado", is_thermal: "Termal",
  is_tropical_island: "Ilha Tropical", is_tundra: "Tundra", is_volcanic: "Vulcânico", is_warm_ocean: "Oceano Quente",
  is_mesa: "Mesa", is_ice_spikes: "Picos de Gelo", is_lukewarm: "Morno", is_mangrove: "Manguezal", is_rainforest: "Floresta Tropical",
  is_salt: "Salgado", is_tropical: "Tropical", is_wasteland: "Ermo", is_steppe: "Estepe",
};

function loadBiomeTags() {
  const raw = {};
  for (const f of V.list(/^data\/[^/]+\/tags\/worldgen\/biome\/.+\.json$/)) {
    const [, ns, rest] = f.match(/^data\/([^/]+)\/tags\/worldgen\/biome\/(.+)\.json$/);
    const id = `${ns}:${rest}`;
    // tags de datapacks diferentes se somam, a menos que uma use "replace": true
    let values = [];
    for (const t of V.allJSON(f)) values = (t.replace ? [] : values).concat((t.values || []).map((v) => (typeof v === "string" ? v : v.id)));
    raw[id] = values;
  }
  // biomas que existem de fato (vanilla + datapacks de mundo, ex.: Terralith)
  const known = new Set(V.list(/^data\/[^/]+\/worldgen\/biome\/.+\.json$/).map((f) => f.replace(/^data\/([^/]+)\/worldgen\/biome\/(.+)\.json$/, "$1:$2")));
  const cache = {};
  const resolve = (tag, seen = new Set()) => {
    if (cache[tag]) return cache[tag];
    if (seen.has(tag)) return [];
    seen.add(tag);
    let out = [];
    if (raw[tag]) {
      for (const v of raw[tag]) {
        if (v.startsWith("#")) out.push(...resolve(v.slice(1), seen));
        else if (v.startsWith("minecraft:")) out.push(v.slice(10));
        else if (known.has(v)) out.push(v);
      }
    } else if (VANILLA_TAGS[tag]) out = VANILLA_TAGS[tag].slice();
    return (cache[tag] = [...new Set(out)].sort());
  };
  const tags = {};
  for (const id of Object.keys(raw)) {
    if (!id.startsWith("cobblemon:") && !id.startsWith("cobbleverse:")) continue;
    const short = id.slice(id.indexOf(":") + 1);
    if (short.startsWith("evolution/")) continue; // tags internas de evolução regional
    tags[id] = { name: TAG_PT[short] || pretty(short), en: pretty(short.replace(/(^|\/)is_/g, "$1")), biomes: resolve(id) };
  }
  for (const id of Object.keys(VANILLA_TAGS)) tags[id] = { name: pretty(id.slice(10)) + " (vanilla)", en: pretty(id.slice(13)) + " (vanilla)", biomes: resolve(id) };
  const extra = [...known].filter((b) => !b.startsWith("minecraft:")).sort();
  return { tags, resolve, extra };
}

// ---------------------------------------------------------------- espécies
const GEN_FROM_DIR = { generation1: 1, generation2: 2, generation3: 3, generation4: 4, generation5: 5, generation6: 6, generation7: 7, generation7b: 7, generation8: 8, generation8a: 8, generation9: 9 };

function parseMoves(list = []) {
  const g = { level: [], egg: [], tm: [], tutor: [], legacy: [], special: [], evolution: [], form_change: [] };
  for (const m of list) {
    const i = m.indexOf(":");
    const k = m.slice(0, i), mv = m.slice(i + 1);
    if (/^\d+$/.test(k)) g.level.push([+k, mv]);
    else (g[k] ||= []).push(mv);
  }
  g.level.sort((a, b) => a[0] - b[0]);
  for (const k of Object.keys(g)) if (!g[k].length) delete g[k];
  return g;
}

function parseAbilities(list = []) {
  return list.map((a) => (a.startsWith("h:") ? { id: a.slice(2), hidden: true } : { id: a }));
}

function slimEvo(e) {
  return clean({
    variant: e.variant,
    result: e.result,
    resultId: toId(String(e.result).split(" ")[0]),
    item: e.requiredContext,
    consume: e.consumeHeldItem || undefined,
    moves: e.learnableMoves,
    req: e.requirements,
  });
}

function behaviourSummary(b = {}) {
  return clean({
    canSleep: b.resting?.canSleep,
    sleepTimes: b.resting?.times,
    sleepLight: b.resting?.light,
    canFly: b.moving?.fly?.canFly,
    canSwim: b.moving?.swim ? !b.moving.swim.avoidsWater : undefined,
    breatheUnderwater: b.moving?.swim?.canBreatheUnderwater,
    canWalkOnWater: b.moving?.swim?.canWalkOnWater,
    canWalkOnLava: b.moving?.swim?.canWalkOnLava,
    hurtByLava: b.moving?.swim?.hurtByLava,
    avoidsLand: b.moving?.walk?.avoidsLand,
    herdMax: b.herd?.maxSize,
    defendsOwner: b.combat?.willDefendOwner,
    fleesPlayer: b.combat?.willFlee,
  });
}

function loadSpecies(L) {
  const list = [];
  const byId = new Map();
  for (const f of dataFiles("species")) {
    const d = V.json(f);
    if (!d?.name) continue;
    const dir = path.posix.basename(path.posix.dirname(f));
    const id = toId(d.name);
    byId.set(id, { id, file: f, dir, d, layer: V.layerOf(f) });
  }
  // species_additions: addons e datapacks alteram espécies existentes (formas novas, montaria, "implemented"...)
  let added = 0;
  for (const f of dataFiles("species_additions")) {
    for (const add of V.allJSON(f)) {
      const target = toId(String(add.target || "").split(":").pop());
      const s = byId.get(target);
      if (!s) continue;
      for (const [k, v] of Object.entries(add)) {
        if (k === "target") continue;
        if (k === "forms") {
          const forms = (s.d.forms ||= []);
          for (const fo of v) {
            const i = forms.findIndex((x) => x.name === fo.name);
            if (i >= 0) forms[i] = { ...forms[i], ...fo }; else forms.push(fo);
          }
        } else if (k === "evolutions") {
          const evs = (s.d.evolutions ||= []);
          for (const e of v) { const i = evs.findIndex((x) => x.id && x.id === e.id); if (i >= 0) evs[i] = e; else evs.push(e); }
        } else s.d[k] = v;
      }
      s.touched = true;
      added++;
    }
  }
  console.log(`  ${byId.size} espécies, ${added} alterações (species_additions)`);
  for (const s of byId.values()) {
    const genLabel = (s.d.labels || []).find((l) => /^gen\d/.test(l));
    s.gen = genLabel ? parseInt(genLabel.slice(3)) : GEN_FROM_DIR[s.dir] || 0;
    list.push(s);
  }
  list.sort((a, b) => a.d.nationalPokedexNumber - b.d.nationalPokedexNumber || a.id.localeCompare(b.id));
  return list;
}

function buildSpeciesEntry(s, L) {
  const d = s.d;
  const descKey = (d.pokedex || [])[0];
  const forms = (d.forms || []).map((fo) => {
    const merged = { ...d, ...fo };
    const fdesc = (fo.pokedex || [])[0];
    return clean({
      name: fo.name,
      aspects: fo.aspects,
      battleOnly: fo.battleOnly,
      types: [merged.primaryType, merged.secondaryType].filter(Boolean),
      stats: merged.baseStats,
      ev: merged.evYield,
      abilities: fo.abilities ? parseAbilities(fo.abilities) : undefined,
      moves: fo.moves ? parseMoves(fo.moves) : undefined,
      height: merged.height,
      weight: merged.weight,
      catchRate: fo.catchRate,
      labels: fo.labels,
      desc: fdesc ? L.t(fdesc) : undefined,
      descEn: fdesc ? L.en(fdesc) : undefined,
      evolutions: (fo.evolutions || []).map(slimEvo),
      preEvolution: fo.preEvolution,
      drops: fo.drops,
      riding: fo.riding ? true : undefined,
    });
  });
  return clean({
    id: s.id,
    num: d.nationalPokedexNumber,
    name: L.t(`cobblemon.species.${s.id}.name`, d.name),
    implemented: !!d.implemented,
    gen: s.gen,
    changedBy: s.touched || !/^mod:cobblemon-(fabric|neoforge|forge)-/i.test(s.layer || "mod:cobblemon-fabric-") ? "pack" : undefined,
    types: [d.primaryType, d.secondaryType].filter(Boolean),
    labels: d.labels,
    desc: descKey ? L.t(descKey) : undefined,
    descEn: descKey ? L.en(descKey) : undefined,
    en: L.en(`cobblemon.species.${s.id}.name`, d.name),
    maleRatio: d.maleRatio,
    height: d.height,
    weight: d.weight,
    abilities: parseAbilities(d.abilities),
    eggGroups: d.eggGroups,
    stats: d.baseStats,
    ev: d.evYield,
    baseExp: d.baseExperienceYield,
    expGroup: d.experienceGroup,
    catchRate: d.catchRate,
    eggCycles: d.eggCycles,
    baseFriendship: d.baseFriendship,
    baseScale: d.baseScale,
    shoulderMountable: d.shoulderMountable,
    riding: d.riding ? true : undefined,
    behaviour: behaviourSummary(d.behaviour),
    drops: d.drops,
    moves: parseMoves(d.moves),
    evolutions: (d.evolutions || []).map(slimEvo),
    preEvolution: d.preEvolution,
    forms,
  });
}

// ---------------------------------------------------------------- spawns
function loadSpawns() {
  const out = [];
  const presets = {};
  for (const f of dataFiles("spawn_detail_presets")) presets[baseName(f)] = V.json(f);
  for (const f of dataFiles("spawn_pool_world")) {
    const d = V.json(f);
    if (!d || d.enabled === false) continue;
    for (const s of d.spawns || []) {
      if (s.type && s.type !== "pokemon") continue;
      if (!s.pokemon) continue;
      const [species, ...aspects] = String(s.pokemon).split(" ");
      const c = s.condition || {};
      const a = s.anticondition || {};
      // estruturas/blocos herdados dos presets
      const presetStructures = (s.presets || []).flatMap((p) => presets[p]?.condition?.structures || []);
      out.push(clean({
        p: toId(species),
        asp: aspects.length ? aspects.join(" ") : undefined,
        b: s.bucket,
        lv: s.level,
        w: s.weight,
        pos: s.spawnablePositionType,
        pre: (s.presets || []).filter((p) => p !== "natural"),
        bio: c.biomes,
        nbio: a.biomes,
        time: c.timeRange,
        sky: c.canSeeSky,
        minSky: c.minSkyLight, maxSky: c.maxSkyLight,
        minL: c.minLight, maxL: c.maxLight,
        minY: c.minY, maxY: c.maxY,
        rain: c.isRaining, thunder: c.isThundering,
        moon: c.moonPhase,
        slime: c.isSlimeChunk,
        snack: c.isPokeSnack,
        lure: c.minLureLevel,
        rod: c.rodType,
        bait: c.bait,
        str: [...(c.structures || []), ...presetStructures].length ? [...new Set([...(c.structures || []), ...presetStructures])] : undefined,
        nstr: a.structures,
        blocks: c.neededNearbyBlocks,
        base: c.neededBaseBlocks,
        mult: (s.weightMultipliers || (s.weightMultiplier ? [s.weightMultiplier] : [])).map((m) => clean({ x: m.multiplier, c: m.condition })),
      }));
    }
  }
  return out;
}

// ---------------------------------------------------------------- outros
function loadSimpleDir(name) {
  const r = {};
  for (const f of dataFiles(name)) { const d = V.json(f); if (d) r[baseName(f)] = d; }
  return r;
}

// ================================================================ main
async function main() {
  const S = SOURCE === "gitlab"
    ? loadGitlab({ src: process.env.COBBLEMON_SRC || path.join(CACHE, "cobblemon"), ref: process.env.COBBLEMON_REF || "main", repoUrl: "https://gitlab.com/cable-mc/cobblemon.git" })
    : await loadModrinthPack({ slug: process.env.MODRINTH_PACK || "cobbleverse", version: process.env.PACK_VERSION, cacheDir: path.join(CACHE, "dl"), modFilter: MOD_FILTER });
  V = S.fs;

  const L = loadLang();
  const SD = loadShowdown();
  const { tags: biomeTags, extra: extraBiomes, resolve: resolveBiomes } = loadBiomeTags();
  // limpa data/ (mantém modelos e texturas se SKIP_LOOKS=1, para testes rápidos)
  for (const f of fs.existsSync(OUT) ? fs.readdirSync(OUT) : []) {
    if (process.env.SKIP_LOOKS === "1" && (f === "models" || f === "tex")) continue;
    fs.rmSync(path.join(OUT, f), { recursive: true, force: true });
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(path.join(PUB, "img", "icons"), { recursive: true });

  // --- espécies
  const raw = loadSpecies(L);
  const species = raw.map((s) => buildSpeciesEntry(s, L));
  const byId = Object.fromEntries(species.map((s) => [s.id, s]));

  // pré-evoluções (inverso)
  for (const s of species) {
    for (const e of s.evolutions || []) {
      const t = byId[e.resultId];
      if (t) (t.evolvesFrom ||= []).push({ id: s.id, evo: e });
    }
  }
  // cadeia evolutiva: raiz -> árvore de ids
  const rootOf = (id, seen = new Set()) => {
    const s = byId[id];
    if (!s || seen.has(id)) return id;
    seen.add(id);
    const parent = s.evolvesFrom?.[0]?.id;
    return parent ? rootOf(parent, seen) : id;
  };
  const tree = (id, seen = new Set()) => {
    if (seen.has(id)) return { id };
    seen.add(id);
    const s = byId[id];
    const kids = [...new Set((s?.evolutions || []).map((e) => e.resultId))].filter((k) => byId[k]);
    return clean({ id, to: kids.map((k) => tree(k, seen)) });
  };
  for (const s of species) s.chain = tree(rootOf(s.id));

  // --- spawns
  const spawns = loadSpawns();
  const spawnsBy = {};
  for (const sp of spawns) (spawnsBy[sp.p] ||= []).push(sp);

  // --- estruturas
  const structures = buildStructures(V, L, { resolveBiomes, spawns, jars: S.jars, nether: VANILLA_TAGS["minecraft:is_nether"], end: VANILLA_TAGS["minecraft:is_end"] });
  console.log(`  ${structures.length} estruturas, ${structures.filter((s) => s.locators).length} com localizador, ${structures.filter((s) => s.pokemon).length} com Pokémon`);

  // --- modelos 3D, texturas e ícones
  // modelos/texturas/ícones só das camadas com licença que permite publicar (ver scripts/lib/licenses.mjs)
  const VA = V.view(assetAllowed);
  buildLooks(VA, species, { root: PUB, iconsOnly: process.env.SKIP_LOOKS === "1" });

  // --- golpes
  const moveLearners = {};
  const addLearner = (mv, sid, how) => {
    const m = (moveLearners[mv] ||= {});
    (m[sid] ||= new Set()).add(how);
  };
  for (const s of species) {
    if (!s.implemented) continue;
    for (const [how, arr] of Object.entries(s.moves || {})) {
      for (const it of arr) addLearner(Array.isArray(it) ? it[1] : it, s.id, how === "level" ? `lv${it[0]}` : how);
    }
  }
  const moves = {};
  for (const [id, m] of Object.entries(SD.Moves)) {
    if (m.isZ || m.isMax) continue;
    const name = L.t(`cobblemon.move.${id}`, m.name);
    moves[id] = clean({
      name,
      en: m.name,
      type: m.type?.toLowerCase(),
      cat: m.category,
      pow: m.basePower || undefined,
      acc: m.accuracy === true ? "—" : m.accuracy,
      pp: m.pp,
      pri: m.priority || undefined,
      target: m.target,
      desc: L.t(`cobblemon.move.${id}.desc`),
      descEn: L.en(`cobblemon.move.${id}.desc`),
      contact: m.flags?.contact ? 1 : undefined,
      past: m.isNonstandard || undefined,
      n: moveLearners[id] ? Object.keys(moveLearners[id]).length : 0,
    });
  }
  const learnersOut = {};
  for (const [mv, obj] of Object.entries(moveLearners)) {
    learnersOut[mv] = Object.entries(obj).map(([sid, hows]) => [sid, [...hows].join(",")]);
  }

  // --- habilidades
  const abilities = {};
  const abilityHolders = {};
  for (const s of species) {
    if (!s.implemented) continue;
    for (const a of s.abilities || []) (abilityHolders[a.id] ||= []).push([s.id, a.hidden ? 1 : 0]);
  }
  for (const [id, a] of Object.entries(SD.Abilities)) {
    if (a.isNonstandard === "CAP") continue;
    abilities[id] = clean({
      name: L.t(`cobblemon.ability.${id}`, a.name),
      en: a.name,
      desc: L.t(`cobblemon.ability.${id}.desc`),
      descEn: L.en(`cobblemon.ability.${id}.desc`),
      holders: abilityHolders[id],
    });
  }

  // --- itens (lang do Cobblemon) + usos
  const items = {};
  const itemKey = (ns, id) => (ns === "cobblemon" ? id : `${ns}:${id}`);
  for (const [k, v] of Object.entries({ ...L.enAll, ...L.pt })) {
    const m = /^item\.([a-z0-9_]+)\.([a-z0-9_]+)$/.exec(k);
    if (!m || !ITEM_NS.includes(m[1])) continue;
    items[itemKey(m[1], m[2])] = clean({
      name: L.t(k, v),
      en: L.en(k),
      desc: fmt(L.t(`${k}.tooltip`) ?? L.t(`${k}.desc`) ?? L.t(`tooltip.${m[1]}.${m[2]}`)),
      descEn: fmt(L.en(`${k}.tooltip`) ?? L.en(`${k}.desc`) ?? L.en(`tooltip.${m[1]}.${m[2]}`)),
      sd: SD.Items[toId(m[2])] ? 1 : undefined,
      mod: m[1] !== "cobblemon" ? m[1] : undefined,
    });
  }
  const itemUse = (raw) => {
    const [ns, id] = String(raw).includes(":") ? String(raw).replace(/^#/, "").split(":") : ["cobblemon", String(raw)];
    const key = itemKey(ns, id);
    return (items[key] ||= clean({ name: L.t(`item.${ns}.${id}`) ?? L.t(`block.${ns}.${id}`) ?? pretty(raw), mc: ns === "minecraft" ? 1 : undefined, mod: ns !== "cobblemon" && ns !== "minecraft" ? ns : undefined }));
  };
  for (const s of species) {
    if (!s.implemented) continue;
    for (const e of [...(s.evolutions || []), ...(s.forms || []).flatMap((f) => f.evolutions || [])]) {
      if (e.item) (itemUse(e.item).evo ||= []).push([s.id, e.resultId, "use"]);
      for (const r of e.req || []) if (r.variant === "held_item") (itemUse(r.itemCondition).evo ||= []).push([s.id, e.resultId, "held"]);
    }
    for (const dr of s.drops?.entries || []) {
      const it = itemUse(dr.item);
      if (dr.item.startsWith("minecraft:")) it.mc = 1;
      (it.drop ||= []).push([s.id, dr.percentage ?? null, dr.quantityRange ?? null]);
    }
  }

  // --- altares de invocação, ícones e origem dos itens
  const berriesRaw = loadSimpleDir("berries");
  buildSummons(V, L, { jars: S.jars, structures, items, speciesIds: new Set(species.map((s) => s.id)) });
  buildItemSources(V, items, { structures, berriesRaw });
  buildItemIcons(VA, items, { root: PUB });

  // --- fósseis, frutas
  const fossils = Object.entries(loadSimpleDir("fossils")).map(([k, v]) => ({ id: k, result: toId(String(v.result).split(" ")[0]), fossils: v.fossils }));
  const berries = Object.entries(berriesRaw).map(([k, v]) => clean({
    id: k,
    name: L.t(`item.cobblemon.${k}`, pretty(k)),
    en: L.en(`item.cobblemon.${k}`, pretty(k)),
    desc: L.t(`item.cobblemon.${k}.tooltip`),
    descEn: L.en(`item.cobblemon.${k}.tooltip`),
    yield: v.baseYield, growth: v.growthTime, refresh: v.refreshRate,
    biomes: v.preferredBiomeTags, mulch: v.favoriteMulches, flavours: v.flavours,
    spawn: (v.spawnConditions || []).length ? v.spawnConditions : undefined,
  }));

  // --- naturezas, tipos
  const natures = Object.entries(SD.Natures).map(([id, n]) => clean({ id, name: L.t(`cobblemon.nature.${id}`, n.name), en: n.name, plus: n.plus, minus: n.minus }));
  const typeNames = {};
  const typechart = {};
  for (const [t, v] of Object.entries(SD.TypeChart)) {
    if (t === "stellar") continue;
    typeNames[t] = L.t(`cobblemon.type.${t}`, pretty(t));
    typechart[t] = v.damageTaken; // 0 normal, 1 super, 2 resiste, 3 imune
  }
  const eggGroups = {};
  const eggGroupsEn = {};
  for (const [k, v] of Object.entries(L.pt)) { const m = /^cobblemon\.egg_group\.([a-z0-9_]+)$/.exec(k); if (m) { eggGroups[m[1]] = v; eggGroupsEn[m[1]] = L.en(k, v); } }
  const stats = {};
  for (const st of ["hp", "attack", "defence", "special_attack", "special_defence", "speed"]) stats[st] = L.t(`cobblemon.stat.${st}.name`, st);

  // ---------------------------------------------------------------- saída
  const index = species.map((s) => clean({
    id: s.id, num: s.num, name: s.name, types: s.types, gen: s.gen, impl: s.implemented ? 1 : 0,
    labels: (s.labels || []).filter((l) => !/^gen\d/.test(l)),
    st: s.stats ? [s.stats.hp, s.stats.attack, s.stats.defence, s.stats.special_attack, s.stats.special_defence, s.stats.speed] : undefined,
    ab: (s.abilities || []).map((a) => a.id),
    forms: (s.forms || []).filter((f) => !f.battleOnly).map((f) => f.name),
    sp: spawnsBy[s.id] ? 1 : 0,
    icon: s.icon ? 1 : undefined,
    rare: [...new Set((spawnsBy[s.id] || []).map((x) => x.b))],
  }));

  let size = 0;
  size += write("pokedex.json", index);
  for (const s of species) size += write(`pokemon/${s.id}.json`, { ...s, spawns: spawnsBy[s.id] || [] });
  size += write("moves.json", moves);
  size += write("move-learners.json", learnersOut);
  size += write("abilities.json", abilities);
  size += write("items.json", items);
  size += write("spawns.json", spawns);
  size += write("biomes.json", { tags: biomeTags, names: BIOME_PT, all: OVERWORLD.concat(VANILLA_TAGS["minecraft:is_nether"], VANILLA_TAGS["minecraft:is_end"]), extra: extraBiomes });
  size += write("fossils.json", fossils);
  size += write("structures.json", structures);
  size += write("berries.json", berries);
  const spawnConfig = S.config.spawning || V.json("data/cobblemon/spawning/best-spawner-config.json");
  const shinyRate = S.config.main?.shinyRate ?? 8192;
  size += write("misc.json", { natures, typeNames, typechart, eggGroups, eggGroupsEn, stats, spawnConfig, shinyRate, maxLevel: S.config.main?.maxPokemonLevel ?? 100 });
  size += write("meta.json", {
    ...S.meta,
    layers: V.layers.filter((l) => l.files).map((l) => l.name),
    assetCredits: PUBLIC ? ASSET_CREDITS : ALL_CREDITS,
    publicAssets: PUBLIC,
    builtAt: new Date().toISOString(),
    counts: {
      species: species.length, implemented: species.filter((s) => s.implemented).length,
      spawns: spawns.length, moves: Object.keys(moves).length, abilities: Object.keys(abilities).length,
      items: Object.keys(items).length, berries: berries.length, fossils: fossils.length, structures: structures.length,
    },
  });
  console.log(`OK: ${species.length} espécies, ${spawns.length} spawns, ${Object.keys(moves).length} golpes → data/ (${(size / 1024 / 1024).toFixed(1)} MB)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
