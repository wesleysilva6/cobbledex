// Extras do modpack:
//  - altares de invocação (LumyMon / Legendary Monuments): qual Pokémon, quais itens e em qual estrutura;
//  - ícones dos itens (texturas do próprio jogo);
//  - de onde vem cada item: receita, baús (loot tables) e mutação de frutas.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { decodePNG, encodePNG } from "./png.mjs";
import { recipeData } from "./structures.mjs";

const noFmt = (s) => String(s ?? "").replace(/§./g, "").trim();
const itemKey = (full) => {
  const [n, id] = String(full).replace(/^#/, "").includes(":") ? String(full).replace(/^#/, "").split(":") : ["cobblemon", String(full)];
  return n === "cobblemon" ? id : `${n}:${id}`;
};
const snake = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();

/** Strings do constant pool de um .class (para ler os altares do LumyMon). */
function classStrings(buf) {
  const out = [];
  const n = buf.readUInt16BE(8);
  let i = 10;
  for (let k = 1; k < n; k++) {
    const tag = buf[i];
    if (tag === 1) { const len = buf.readUInt16BE(i + 1); out.push(buf.toString("utf8", i + 3, i + 3 + len)); i += 3 + len; }
    else if ([3, 4, 9, 10, 11, 12, 17, 18].includes(tag)) i += 5;
    else if (tag === 5 || tag === 6) { i += 9; k++; }
    else if ([7, 8, 16, 19, 20].includes(tag)) i += 3;
    else if (tag === 15) i += 4;
    else break;
  }
  return out;
}
const levelsOf = (strs, mon) => {
  const lv = strs.filter((s) => /level=\d+/.test(s) && (!mon || s.startsWith(mon + " ") || s.startsWith("%s"))).map((s) => +s.match(/level=(\d+)/)[1]);
  return lv.length ? (Math.min(...lv) === Math.max(...lv) ? `${lv[0]}` : `${Math.min(...lv)}–${Math.max(...lv)}`) : undefined;
};

// ---------------------------------------------------------------- altares
/** Mecânicas que não seguem o padrão "item no altar" (confirmadas pelos textos do próprio mod). */
const SPECIAL = {
  "lumymon:space_time_altar": [
    { p: "dialga", items: ["mega_showdown:adamant_orb", "lumymon:red_chain"], note: ["Coloque o Adamant Orb no altar e use a Red Chain.", "Place the Adamant Orb on the altar, then use the Red Chain."] },
    { p: "palkia", items: ["mega_showdown:lustrous_orb", "lumymon:red_chain"], note: ["Coloque o Lustrous Orb no altar e use a Red Chain.", "Place the Lustrous Orb on the altar, then use the Red Chain."] },
  ],
  "lumymon:regigigas_statue": [
    { p: "regigigas", items: ["lumymon:titan_relic"], note: ["Precisa ter Regirock, Regice, Registeel, Regieleki e Regidrago na equipe.", "You need Regirock, Regice, Registeel, Regieleki and Regidrago in your party."] },
  ],
  "lumymon:calyrex_statue": [{ p: "calyrex", items: ["lumymon:calyrex_crown"], note: ["Coloque a coroa sobre a estátua.", "Place the crown on the statue."] }],
  "lumymon:summon_trigger": [
    { p: "glastrier", items: ["lumymon:iceroot_carrot"], note: ["Desperta o corcel glacial na Crown Spire.", "Awakens the Glacial Steed in the Crown Spire."] },
    { p: "spectrier", items: ["lumymon:shaderoot_carrot"], note: ["Desperta o corcel espectral no Crown Cemetery.", "Awakens the Spectral Steed in the Crown Cemetery."] },
  ],
  "lumymon:arceus_pedestal": [{ p: "arceus", plates: true, note: ["Coloque uma Placa (Plate) diferente em cada pedestal; com todas reunidas, Arceus aparece.", "Put a different Plate on each pedestal; once all are gathered, Arceus appears."] }],
  "legendarymonuments:firescourge_shrine": [{ p: "chiyu", items: ["legendarymonuments:firescourge_stake"], note: ["Ative as estacas (Firescourge Stake) do santuário.", "Activate the shrine's stakes (Firescourge Stake)."] }],
  "legendarymonuments:icerend_shrine": [{ p: "chienpao", items: ["legendarymonuments:icerend_stake"], note: ["Ative as estacas (Icerend Stake) do santuário.", "Activate the shrine's stakes (Icerend Stake)."] }],
  "legendarymonuments:groundblight_shrine": [{ p: "tinglu", items: ["legendarymonuments:groundblight_stake"], note: ["Ative as estacas (Groundblight Stake) do santuário.", "Activate the shrine's stakes (Groundblight Stake)."] }],
  "legendarymonuments:grasswither_shrine": [{ p: "wochien", items: ["legendarymonuments:grasswither_stake"], note: ["Ative as estacas (Grasswither Stake) do santuário.", "Activate the shrine's stakes (Grasswither Stake)."] }],
  "legendarymonuments:eternatus_cocoon": [{ p: "eternatus", note: ["Interaja com o casulo de Eternatus.", "Interact with Eternatus' cocoon."] }],
};

export function buildSummons(V, L, { jars, structures, items, speciesIds, log = console.log }) {
  // 1) altares do LumyMon pelo código (getActivationItem / getPokemonName)
  const altars = new Map(); // bloco -> [{p, items, lv, note}]
  for (const files of jars.values()) {
    for (const [name, get] of files) {
      const m = /^com\/lumyverse\/lumymon\/block\/custom\/([A-Za-z]+(?:Altar|Shrine|Statue|Pedestal|Trigger))\.class$/.exec(name);
      if (!m) continue;
      const block = `lumymon:${snake(m[1])}`;
      const strs = classStrings(get());
      if (SPECIAL[block]) {
        altars.set(block, SPECIAL[block].map((x) => ({ ...x, lv: levelsOf(strs, x.p) })));
        continue;
      }
      // o valor vem logo depois do método (pulando descritores como "()Lnet/...;")
      const at = (k, ok) => { const i = strs.indexOf(k); if (i < 0) return null; for (let j = i + 1; j < Math.min(strs.length, i + 8); j++) if (ok(strs[j])) return strs[j]; return null; };
      const item = at("getActivationItem", (s) => /^[A-Z][A-Z0-9_]+$/.test(s) && !/^(CODEC|SHAPE|FACING|SUMMON_ANCHOR)$/.test(s));
      const mon = at("getPokemonName", (s) => speciesIds.has(s));
      if (!item || !mon) continue;
      altars.set(block, [{ p: mon, items: [`lumymon:${item.toLowerCase()}`], lv: levelsOf(strs, mon), anchor: !!at("getRequiredAnchorBlock", (s) => s === "SUMMON_ANCHOR") }]);
    }
  }
  for (const [block, list] of Object.entries(SPECIAL)) if (!altars.has(block) && block.startsWith("legendarymonuments:")) altars.set(block, list);

  // 2) em qual arquivo .nbt de estrutura cada bloco aparece
  const ids = [...altars.keys()];
  const nbtBlocks = new Map(); // "ns:path" -> Set(blocos)
  for (const p of V.list(/^data\/[^/]+\/structures?\/.+\.nbt$/)) {
    let b = V.read(p);
    try { b = zlib.gunzipSync(b); } catch { /* não comprimido */ }
    const s = b.toString("latin1");
    const found = ids.filter((id) => s.includes(id));
    if (!found.length) continue;
    const [, n, rest] = p.match(/^data\/([^/]+)\/structures?\/(.+)\.nbt$/);
    nbtBlocks.set(`${n}:${rest}`, new Set(found));
  }

  // 3) peças (template pools) de cada estrutura -> blocos
  const poolLocs = (poolId, seen = new Set()) => {
    if (!poolId || seen.has(poolId)) return [];
    seen.add(poolId);
    const [n, p] = String(poolId).split(":");
    const j = V.json(`data/${n}/worldgen/template_pool/${p}.json`);
    const locs = [];
    const el = (e) => { if (!e) return; if (e.location) locs.push(String(e.location).includes(":") ? e.location : `minecraft:${e.location}`); for (const x of e.elements || []) el(x); };
    for (const e of j?.elements || []) el(e.element);
    return locs;
  };
  const used = new Set();
  for (const s of structures) {
    const [n, p] = s.id.split(":");
    const def = V.json(`data/${n}/worldgen/structure/${p}.json`);
    const locs = new Set(poolLocs(def?.start_pool));
    // peças ligadas por jigsaw costumam ficar em pools com o mesmo prefixo
    const prefix = String(def?.start_pool || "").replace(/\/[^/]*$/, "/");
    const own = p.split("/").pop();
    if (prefix.includes("/") && prefix.split(":")[1]?.split("/").includes(own)) for (const tp of V.list(new RegExp(`^data/${prefix.split(":")[0]}/worldgen/template_pool/${prefix.split(":")[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.+\\.json$`))) {
      const id = tp.replace(/^data\/([^/]+)\/worldgen\/template_pool\/(.+)\.json$/, "$1:$2");
      for (const l of poolLocs(id)) locs.add(l);
    }
    const blocks = new Set();
    for (const l of locs) for (const b of nbtBlocks.get(l) || []) blocks.add(b);
    // fallback: nome do arquivo igual ao da estrutura
    if (!blocks.size) for (const [loc, bs] of nbtBlocks) if (loc.split("/").pop() === p.split("/").pop()) bs.forEach((b) => blocks.add(b));
    if (!blocks.size) continue;
    const plates = Object.keys(items).filter((k) => /^mega_showdown:[a-z]+_plate$/.test(k) && !/legend|blank/.test(k));
    s.summons = [];
    for (const b of blocks) {
      for (const a of altars.get(b) || []) {
        used.add(b);
        const [bn, bid] = b.split(":");
        s.summons.push(clean({
          p: a.p,
          block: b,
          blockName: L.t(`block.${bn}.${bid}`) ?? undefined,
          blockEn: L.en(`block.${bn}.${bid}`) ?? undefined,
          items: (a.plates ? plates : a.items || []).map(itemKey),
          lv: a.lv,
          anchor: a.anchor ? 1 : undefined,
          note: a.note?.[0], noteEn: a.note?.[1],
        }));
      }
    }
    if (s.summons.length) {
      if (!["legendary", "gym"].includes(s.cat)) s.cat = "legendary";
    } else delete s.summons;
  }

  // 4) itens: "usado para invocar"
  for (const s of structures) for (const sm of s.summons || []) for (const it of sm.items) {
    const [inn, iid] = it.includes(":") ? it.split(":") : ["cobblemon", it];
    const entry = (items[it] ||= clean({ name: L.t(`item.${inn}.${iid}`) ?? L.t(`block.${inn}.${iid}`) ?? iid.replace(/_/g, " "), en: L.en(`item.${inn}.${iid}`) ?? L.en(`block.${inn}.${iid}`), mod: inn !== "cobblemon" ? inn : undefined }));
    (entry.summon ||= []).push([sm.p, s.id]);
  }
  const n = structures.reduce((a, s) => a + (s.summons?.length || 0), 0);
  log(`  ${n} invocações em altares (${used.size} tipos de altar com estrutura; ${altars.size} altares no código)`);
}
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));

// ---------------------------------------------------------------- ícones dos itens
/** Copia a textura (1º quadro) de cada item para img/items/<ns>/<id>.png e marca items[k].img = 1. */
export function buildItemIcons(V, items, { root, log = console.log }) {
  const out = path.join(root, "img", "items");
  fs.rmSync(out, { recursive: true, force: true });
  let count = 0;
  const texFile = (ref) => {
    if (!ref) return null;
    const [n, p] = String(ref).includes(":") ? String(ref).split(":") : ["minecraft", String(ref)];
    const f = `assets/${n}/textures/${p}.png`;
    return V.has(f) ? f : null;
  };
  const fromModel = (n, id, depth = 0) => {
    const m = V.json(`assets/${n}/models/item/${id}.json`);
    if (!m) return null;
    const t = m.textures || {};
    const tex = texFile(t.layer0) || texFile(t.all) || texFile(t.top) || texFile(t.side) || texFile(t.texture) || texFile(Object.values(t)[0]);
    if (tex) return tex;
    // modelo de bloco: herda do modelo do bloco
    const par = String(m.parent || "");
    if (depth < 2 && par.includes(":item/")) { const [pn, pp] = par.split(":"); return fromModel(pn, pp.replace(/^item\//, ""), depth + 1); }
    return null;
  };
  for (const key of Object.keys(items)) {
    const [n, id] = key.includes(":") ? key.split(":") : ["cobblemon", key];
    if (n === "minecraft") continue;
    const src = fromModel(n, id) || texFile(`${n}:item/${id}`) || texFile(`${n}:block/${id}`);
    if (!src) continue;
    let buf = V.read(src);
    try {
      const img = decodePNG(buf);
      if (img.height > img.width) { // textura animada: só o 1º quadro
        const w = img.width;
        buf = encodePNG({ width: w, height: w, data: img.data.subarray(0, w * w * 4) });
      }
    } catch { continue; }
    const dest = path.join(out, n, `${id}.png`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    items[key].img = 1;
    count++;
  }
  log(`  ${count} ícones de itens`);
}

// ---------------------------------------------------------------- de onde vem cada item
export function buildItemSources(V, items, { structures, berriesRaw, log = console.log }) {
  // receitas indexadas pelo resultado
  let nRec = 0;
  for (const p of V.list(/^data\/[^/]+\/recipes?\/.+\.json$/)) {
    const r = V.json(p);
    if (!r) continue;
    const res = r.result;
    const rid = typeof res === "string" ? res : res?.id || res?.item;
    if (!rid) continue;
    const key = itemKey(rid);
    if (!items[key] || items[key].recipe) continue;
    const rec = recipeData(V, r);
    if (!rec) continue;
    items[key].recipe = rec;
    nRec++;
  }

  // baús e outras tabelas de loot
  const stByBase = new Map();
  for (const s of structures) stByBase.set(s.id.split(":")[1].split("/").pop(), s.id);
  let nLoot = 0;
  for (const p of V.list(/^data\/[^/]+\/loot_tables?\/.+\.json$/)) {
    if (/\/loot_tables?\/(blocks|entities)\//.test(p)) continue;
    const [, n, rest] = p.match(/^data\/([^/]+)\/loot_tables?\/(.+)\.json$/);
    const table = `${n}:${rest}`;
    const j = V.json(p);
    if (!j) continue;
    const found = new Set();
    const walk = (o) => {
      if (Array.isArray(o)) return o.forEach(walk);
      if (!o || typeof o !== "object") return;
      if (o.type === "minecraft:item" && o.name) found.add(itemKey(o.name));
      for (const v of Object.values(o)) if (v && typeof v === "object") walk(v);
    };
    walk(j.pools);
    if (!found.size) continue;
    const base = rest.split("/").pop();
    const near = stByBase.has(base) ? base : [...stByBase.keys()].filter((b) => b.length > 3 && base.includes(b)).sort((a, b) => b.length - a.length)[0];
    const st = near ? stByBase.get(near) : undefined;
    for (const k of found) {
      if (!items[k] || items[k].mc) continue;
      const arr = (items[k].loot ||= []);
      if (arr.length < 40 && !arr.some((x) => x[0] === table)) { arr.push(st ? [table, st] : [table]); nLoot++; }
    }
  }

  // frutas: geradas por mutação (plantar A ao lado de B)
  for (const [id, b] of Object.entries(berriesRaw)) {
    for (const [other, result] of Object.entries(b.mutations || {})) {
      const r = itemKey(result);
      if (!items[r]) continue;
      const pair = [id, itemKey(other)].sort();
      const arr = (items[r].mut ||= []);
      if (!arr.some((x) => x[0] === pair[0] && x[1] === pair[1])) arr.push(pair);
    }
  }
  log(`  fontes de itens: ${nRec} receitas, ${nLoot} entradas de loot`);
}
