// Estruturas do mundo: onde geram, raridade, quais Pokémon aparecem nelas e como localizá-las
// (radares/itens do LumyMon, mapas do cartógrafo, mapas em baús e /locate).
import path from "node:path";

const strip = (o) => {
  const r = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && !(Array.isArray(v) && !v.length)) r[k] = v;
  return r;
};
const pretty = (s) => String(s).replace(/^#?[a-z0-9_.-]+:/, "").split("/").pop().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const noFmt = (s) => String(s ?? "").replace(/§./g, "");

// estruturas vanilla citadas por spawns (não existem como arquivo no pack)
const VANILLA = ["village_plains", "village_desert", "village_savanna", "village_snowy", "village_taiga", "desert_pyramid", "jungle_pyramid",
  "swamp_hut", "igloo", "pillager_outpost", "mansion", "monument", "stronghold", "mineshaft", "mineshaft_mesa", "ancient_city", "trail_ruins",
  "trial_chambers", "shipwreck", "shipwreck_beached", "ocean_ruin_cold", "ocean_ruin_warm", "ruined_portal", "fortress", "bastion_remnant",
  "nether_fossil", "end_city", "buried_treasure"];

export function buildStructures(V, L, { resolveBiomes, spawns, jars, nether = [], end = [], log = console.log }) {
  // --- tags de estrutura (somadas entre camadas)
  const tagFiles = V.list(/^data\/[^/]+\/tags\/worldgen\/structure\/.+\.json$/);
  const rawTags = {};
  for (const f of tagFiles) {
    const [, n, rest] = f.match(/^data\/([^/]+)\/tags\/worldgen\/structure\/(.+)\.json$/);
    let values = [];
    for (const t of V.allJSON(f)) values = (t.replace ? [] : values).concat((t.values || []).map((v) => (typeof v === "string" ? v : v.id)));
    rawTags[`${n}:${rest}`] = values;
  }
  const resolveTag = (tag, seen = new Set()) => {
    if (seen.has(tag)) return [];
    seen.add(tag);
    return (rawTags[tag] || []).flatMap((v) => (v.startsWith("#") ? resolveTag(v.slice(1), seen) : [v]));
  };
  const resolveRef = (ref) => {
    const r = String(ref);
    if (r.startsWith("#")) return resolveTag(r.slice(1));
    if (byId.has(r)) return [r];
    if (rawTags[r]) return resolveTag(r); // alguns mods passam a tag sem "#"
    return [r];
  };

  // --- estruturas
  const byId = new Map();
  for (const f of V.list(/^data\/[^/]+\/worldgen\/structure\/.+\.json$/)) {
    const [, n, rest] = f.match(/^data\/([^/]+)\/worldgen\/structure\/(.+)\.json$/);
    const d = V.json(f);
    if (!d) continue;
    const id = `${n}:${rest}`;
    const biomesRef = d.biomes;
    let biomes = [];
    if (typeof biomesRef === "string") biomes = biomesRef.startsWith("#") ? resolveBiomes(biomesRef.slice(1)) : [biomesRef.replace(/^minecraft:/, "")];
    else if (Array.isArray(biomesRef)) biomes = biomesRef.flatMap((b) => (b.startsWith("#") ? resolveBiomes(b.slice(1)) : [b.replace(/^minecraft:/, "")]));
    byId.set(id, {
      id, ns: n, path: rest, layer: V.layerOf(f), type: String(d.type || "").replace(/^minecraft:/, ""),
      biomeTag: typeof biomesRef === "string" ? biomesRef : undefined, biomes: [...new Set(biomes)].sort(),
    });
  }
  for (const v of VANILLA) {
    const id = `minecraft:${v}`;
    if (!byId.has(id)) byId.set(id, { id, ns: "minecraft", path: v, vanilla: true, biomes: [] });
  }

  // --- conjuntos (raridade)
  for (const f of V.list(/^data\/[^/]+\/worldgen\/structure_set\/.+\.json$/)) {
    const d = V.json(f);
    if (!d?.structures) continue;
    const pl = d.placement || {};
    const total = d.structures.reduce((a, s) => a + (s.weight || 1), 0);
    for (const s of d.structures) {
      const st = byId.get(s.structure);
      if (!st) continue;
      Object.assign(st, strip({
        spacing: pl.spacing, separation: pl.separation, frequency: pl.frequency != null && pl.frequency < 1 ? pl.frequency : undefined,
        share: d.structures.length > 1 ? +((s.weight || 1) / total).toFixed(3) : undefined,
        placement: String(pl.type || "").replace(/^minecraft:/, "") || undefined,
      }));
    }
  }

  // --- nomes
  const nameKeys = (st) => [`structure.${st.ns}.${st.path}`, `structure.cobblenav.${st.path}`, `structure.cobblenav.${path.posix.basename(st.path)}`, `structure.${st.ns}.${path.posix.basename(st.path)}`];
  for (const st of byId.values()) {
    const key = nameKeys(st).find((k) => L.pt[k] || L.enAll[k]);
    st.name = key ? noFmt(L.t(key)) : pretty(st.path);
    st.en = key ? noFmt(L.en(key, st.name)) : pretty(st.path);
    const b = st.biomes;
    st.dim = b.length && b.every((x) => nether.includes(x) || /nether|crimson|warped|basalt|soul_sand/.test(x)) ? "nether"
      : b.length && b.every((x) => end.includes(x) || /end_|the_end/.test(x)) ? "end" : "overworld";
  }

  // --- Pokémon que nascem nelas
  for (const s of spawns) {
    for (const ref of s.str || []) for (const id of resolveRef(ref)) {
      const st = byId.get(id);
      if (st) (st.pokemon ||= new Set()).add(s.p);
    }
  }

  // --- como localizar
  const loc = (ids, l) => { for (const id of ids) { const st = byId.get(id); if (st) (st.locators ||= []).push(l); } };
  // radares e itens do LumyMon (pares item → estrutura no código do mod)
  for (const [jar, files] of jars || []) {
    for (const [p, get] of files) {
      if (!p.endsWith("/ModItems.class")) continue;
      const pairs = parseItemTargets(get());
      const n = (jar.match(/^([a-z]+)/i) || [])[1]?.toLowerCase() || "mod";
      let count = 0;
      for (const { item, target, dim } of pairs) {
        const nsItem = files.has(`assets/lumymon/lang/en_us.json`) ? "lumymon" : n;
        const key = `item.${nsItem}.${item}`;
        if (!L.enAll[key] && !L.pt[key]) continue; // só itens de verdade
        const ids = resolveRef(target);
        if (!ids.some((id) => byId.has(id))) continue;
        loc(ids, strip({
          kind: "item", item: `${nsItem}:${item}`, name: noFmt(L.t(key, pretty(item))), en: noFmt(L.en(key, pretty(item))),
          desc: noFmt(L.t(`tooltip.${nsItem}.${item}`)) || undefined, descEn: noFmt(L.en(`tooltip.${nsItem}.${item}`)) || undefined,
          dim: dim ? dim.replace("minecraft:", "") : undefined, recipe: recipeOf(V, `${nsItem}:${item}`),
        }));
        count++;
      }
      if (count) log(`  localizadores: ${count} itens em ${jar}`);
    }
  }
  // mapas de exploração (trocas do cartógrafo e baús)
  for (const f of V.list(/^data\/[^/]+\/(trades|loot_table|villager_trades)\/.+\.json$/)) {
    const d = V.json(f);
    if (!d) continue;
    const isTrade = /\/(trades|villager_trades)\//.test(f);
    walk(d, (o, parentTrade) => {
      if (o?.function !== "minecraft:exploration_map" || !o.destination) return;
      const ids = resolveRef("#" + o.destination.replace(/^#/, ""));
      const trade = parentTrade;
      loc(ids.length ? ids : [o.destination], strip({
        kind: isTrade ? "trade" : "loot",
        source: f.replace(/^data\/([^/]+)\/[^/]+\//, "$1:").replace(/\.json$/, ""),
        cost: trade ? [trade.cost_a?.name, trade.cost_b?.name].filter(Boolean) : undefined,
        mapName: mapName(trade?.result || null),
      }));
    });
  }

  // nome melhor quando o pack não traduz: nome do mapa do cartógrafo; e categoria
  for (const st of byId.values()) {
    const ls = st.locators || [];
    const mapN = ls.map((l) => l.mapName).find(Boolean);
    const hasKey = nameKeys(st).some((k) => L.pt[k] || L.enAll[k]);
    if (!hasKey && mapN) st.name = st.en = mapN;
    const txt = `${st.path} ${mapN || ""} ${ls.map((l) => l.descEn || "").join(" ")}`.toLowerCase();
    st.cat = /gym|league/.test(txt) ? "gym"
      : st.path.startsWith("habitats/") ? "habitat"
      : st.ns === "mega_showdown" ? "mega"
      : /mythical\//.test(st.path) ? "legendary"
      : ls.some((l) => /radar|proof|card/.test(l.item || "")) || /legendary|shrine|temple|tower|pillar|garden|island/.test(st.path) || st.ns === "legendarymonuments" ? "legendary"
      : /fossil|prehistoric/.test(st.path) ? "fossil"
      : /ruin|henge|crypt|bunker|oubliette/.test(st.path) ? "ruins"
      : /village|town|city|center|mart|store|shop|house/.test(st.path) ? "village"
      : /shipwreck|boat|ocean|monument/.test(st.path) ? "ocean"
      : "other";
  }

  const list = [...byId.values()].map((st) => strip({
    cat: st.cat,
    id: st.id, name: st.name, en: st.en !== st.name ? st.en : undefined, ns: st.ns, vanilla: st.vanilla ? 1 : undefined,
    layer: st.layer, type: st.type, dim: st.dim, biomeTag: st.biomeTag, biomes: st.biomes,
    spacing: st.spacing, separation: st.separation, frequency: st.frequency, share: st.share,
    pokemon: st.pokemon ? [...st.pokemon].sort() : undefined, locators: dedupe(st.locators),
  }));
  // estruturas vanilla só entram se algum Pokémon nasce nelas
  return list.filter((s) => !s.vanilla || s.pokemon).sort((a, b) => a.name.localeCompare(b.name));
}

function dedupe(arr) {
  if (!arr) return undefined;
  const seen = new Set();
  return arr.filter((l) => { const k = JSON.stringify(l); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Percorre um JSON chamando fn(obj, trocaMaisPróxima). */
function walk(o, fn, trade = null) {
  if (Array.isArray(o)) { for (const x of o) walk(x, fn, trade); return; }
  if (!o || typeof o !== "object") return;
  const t = o.cost_a || o.result ? o : trade;
  fn(o, t);
  for (const v of Object.values(o)) walk(v, fn, t);
}

function mapName(result) {
  const f = (result?.functions || []).find((x) => x.function === "minecraft:set_name");
  if (!f) return undefined;
  return noFmt(typeof f.name === "string" ? f.name : f.name?.text || "") || undefined;
}

export function recipeOf(V, itemId) {
  const [n, id] = itemId.split(":");
  const r = V.json(`data/${n}/recipe/${id}.json`) || V.json(`data/${n}/recipes/${id}.json`);
  return r ? recipeData(V, r) : undefined;
}

// tags comuns que não existem nos arquivos (vêm do jogo base / loaders): item representativo
const TAG_GUESS = [
  [/^c:ingots\/(.+)$/, (m) => `minecraft:${m[1]}_ingot`], [/^c:nuggets\/(.+)$/, (m) => `minecraft:${m[1]}_nugget`],
  [/^c:gems\/(.+)$/, (m) => `minecraft:${m[1]}`], [/^c:dusts\/(.+)$/, (m) => `minecraft:${m[1]}_dust`],
  [/^c:storage_blocks\/(.+)$/, (m) => `minecraft:${m[1]}_block`], [/^c:dyes\/(.+)$/, (m) => `minecraft:${m[1]}_dye`],
  [/^c:rods\/(wooden|wood)$/, () => "minecraft:stick"], [/^c:rods\/blaze$/, () => "minecraft:blaze_rod"], [/^c:rods\/breeze$/, () => "minecraft:breeze_rod"],
  [/^c:(chests|chests\/wooden)$/, () => "minecraft:chest"], [/^c:glass_blocks/, () => "minecraft:glass"], [/^c:glass_panes/, () => "minecraft:glass_pane"],
  [/^c:strings?$/, () => "minecraft:string"], [/^c:slime_balls?$/, () => "minecraft:slime_ball"], [/^c:leathers?$/, () => "minecraft:leather"],
  [/^c:feathers?$/, () => "minecraft:feather"], [/^c:obsidians?/, () => "minecraft:obsidian"], [/^c:stones?$/, () => "minecraft:stone"],
  [/^c:cobblestones?/, () => "minecraft:cobblestone"], [/^c:ender_pearls?$/, () => "minecraft:ender_pearl"], [/^c:gunpowders?$/, () => "minecraft:gunpowder"],
  [/^c:eggs?$/, () => "minecraft:egg"], [/^c:bones?$/, () => "minecraft:bone"], [/^c:sands?$/, () => "minecraft:sand"], [/^c:crops\/(.+)$/, (m) => `minecraft:${m[1]}`],
  [/^c:foods?\/(.+)$/, (m) => `minecraft:${m[1]}`], [/^c:buckets?\/water$/, () => "minecraft:water_bucket"], [/^c:buckets?\/milk$/, () => "minecraft:milk_bucket"],
  [/^minecraft:planks$/, () => "minecraft:oak_planks"], [/^minecraft:logs(_that_burn)?$/, () => "minecraft:oak_log"], [/^minecraft:wool$/, () => "minecraft:white_wool"],
  [/^minecraft:wooden_slabs$/, () => "minecraft:oak_slab"], [/^minecraft:wooden_buttons$/, () => "minecraft:oak_button"], [/^minecraft:(small_)?flowers$/, () => "minecraft:dandelion"],
  [/^minecraft:stone_crafting_materials$/, () => "minecraft:cobblestone"], [/^minecraft:stone_tool_materials$/, () => "minecraft:cobblestone"], [/^minecraft:coals$/, () => "minecraft:coal"],
  [/^c:tools\/shields?$/, () => "minecraft:shield"], [/^minecraft:(wooden_)?buttons$/, () => "minecraft:oak_button"], [/^c:fertilizers?$/, () => "minecraft:bone_meal"],
  [/^c:raw_materials\/(.+)$/, (m) => `minecraft:raw_${m[1]}`], [/^c:mushrooms$/, () => "minecraft:red_mushroom"], [/^c:concretes?$/, () => "minecraft:white_concrete"],
  [/^c:bricks\/normal$/, () => "minecraft:brick"], [/^c:buckets?\/empty$/, () => "minecraft:bucket"], [/^c:bricks\/nether$/, () => "minecraft:nether_brick"],
  [/^minecraft:leaves$/, () => "minecraft:oak_leaves"], [/^minecraft:saplings$/, () => "minecraft:oak_sapling"], [/^minecraft:sand$/, () => "minecraft:sand"], [/^minecraft:fishes$/, () => "minecraft:cod"],
];
const tagCache = new Map();
/** Primeiro item de uma tag (segue tags aninhadas); cai em palpites para tags do jogo base. */
export function tagRep(V, tag, depth = 0) {
  const t = String(tag).replace(/^#/, "");
  if (tagCache.has(t)) return tagCache.get(t);
  const [n, p] = t.split(":");
  let rep = null;
  const j = depth < 4 && (V.json(`data/${n}/tags/item/${p}.json`) || V.json(`data/${n}/tags/items/${p}.json`));
  for (const v of j?.values || []) {
    const id = typeof v === "string" ? v : v?.id;
    if (!id) continue;
    rep = id.startsWith("#") ? tagRep(V, id, depth + 1) : id;
    if (rep) break;
  }
  if (!rep) for (const [re, f] of TAG_GUESS) { const m = t.match(re); if (m) { rep = f(m); break; } }
  tagCache.set(t, rep);
  return rep;
}

/** Converte uma receita (JSON do jogo) em dados para desenhar a interface (grade da bancada, fornalha…). */
export function recipeData(V, r) {
  const ref = (x) => { if (!x) return null; if (Array.isArray(x)) return ref(x[0]); if (typeof x === "string") return x; return x.item || x.id || (x.tag ? "#" + x.tag : null); };
  const type = String(r.type || "").replace(/^minecraft:(crafting_)?/, "");
  const out = { type };
  if (r.key && r.pattern) {
    const rows = r.pattern.map((row) => String(row));
    const w = Math.max(...rows.map((x) => x.length));
    // centraliza como no jogo (receitas menores que 3×3 cabem em qualquer posição)
    const offY = rows.length < 3 ? Math.floor((3 - rows.length) / 2) : 0, offX = w < 3 ? Math.floor((3 - w) / 2) : 0;
    out.grid = Array(9).fill(null);
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== " ") out.grid[(y + offY) * 3 + x + offX] = ref(r.key[ch]); }));
  } else if (r.ingredients) out.ing = r.ingredients.map(ref).filter(Boolean);
  else if (r.ingredient) out.ing = [ref(r.ingredient)].filter(Boolean);
  if (r.base || r.addition || r.template) out.smith = [ref(r.template), ref(r.base), ref(r.addition)];
  const cells = [...(out.grid || []), ...(out.ing || []), ...(out.smith || [])].filter(Boolean);
  if (!cells.length) return undefined;
  // lista compacta "N× item" (busca, chips)
  const c = {};
  for (const k of cells) c[k] = (c[k] || 0) + 1;
  out.items = Object.entries(c).map(([k, v]) => (v > 1 ? `${v}× ${k}` : k));
  const rep = {};
  for (const k of cells) if (k.startsWith("#")) { const x = tagRep(V, k); if (x) rep[k] = x; }
  if (Object.keys(rep).length) out.rep = rep;
  const res = r.result;
  if (typeof res === "object" && (res.count || 1) > 1) out.n = res.count;
  if (r.cookingtime) out.time = r.cookingtime;
  return out;
}

/** Lê o "constant pool" de um .class e extrai pares item → estrutura alvo (padrão do LumyMon). */
export function parseItemTargets(buf) {
  const strings = [];
  const n = buf.readUInt16BE(8);
  let i = 10;
  for (let k = 1; k < n; k++) {
    const tag = buf[i];
    if (tag === 1) { const len = buf.readUInt16BE(i + 1); strings.push(buf.toString("utf8", i + 3, i + 3 + len)); i += 3 + len; }
    else if ([3, 4, 9, 10, 11, 12, 17, 18].includes(tag)) i += 5;
    else if (tag === 5 || tag === 6) { i += 9; k++; }
    else if ([7, 8, 16, 19, 20].includes(tag)) i += 3;
    else if (tag === 15) i += 4;
    else break;
  }
  const pairs = [];
  let cur = null;
  for (const s of strings) {
    if (/^[a-z0-9_]+$/.test(s) && s.length > 3) { cur = { item: s }; continue; }
    if (!cur || !/^[a-z0-9_]+:[a-z0-9_/]+$/.test(s)) continue;
    if (s.startsWith("minecraft:")) { if (cur.target && /^minecraft:(overworld|the_nether|the_end)$/.test(s)) cur.dim = s; continue; }
    if (!cur.target) { cur.target = s; pairs.push(cur); }
  }
  return pairs;
}
