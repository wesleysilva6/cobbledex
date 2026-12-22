// Traduz as regras do Cobblemon (requisitos de evolução, condições de spawn) para texto (PT ou EN).
import { esc, prettyId, typeName, statName, bucket, itemImg, monImg, typesPlain } from "./ui.js";
import { EN, tr, t, loc } from "./i18n.js";
import { ic } from "./icons.js";

const TIME = EN
  ? { day: "day", night: "night", dawn: "dawn", dusk: "dusk", twilight: "twilight", morning: "morning", noon: "noon", afternoon: "afternoon", midnight: "midnight" }
  : { day: "de dia", night: "à noite", dawn: "ao amanhecer", dusk: "ao entardecer", twilight: "no crepúsculo", morning: "de manhã", noon: "ao meio-dia", afternoon: "à tarde", midnight: "à meia-noite" };
const MOON = EN
  ? { FULL_MOON: "full moon", NEW_MOON: "new moon", WANING_GIBBOUS: "waning gibbous", WAXING_GIBBOUS: "waxing gibbous", FIRST_QUARTER: "first quarter", LAST_QUARTER: "last quarter", WANING_CRESCENT: "waning crescent", WAXING_CRESCENT: "waxing crescent" }
  : { FULL_MOON: "lua cheia", NEW_MOON: "lua nova", WANING_GIBBOUS: "lua minguante gibosa", WAXING_GIBBOUS: "lua crescente gibosa", FIRST_QUARTER: "quarto crescente", LAST_QUARTER: "quarto minguante", WANING_CRESCENT: "lua minguante", WAXING_CRESCENT: "lua crescente" };
const MOON_NUM = EN
  ? ["full moon", "waning gibbous", "last quarter", "waning crescent", "new moon", "waxing crescent", "first quarter", "waxing gibbous"]
  : ["lua cheia", "minguante gibosa", "quarto minguante", "minguante", "lua nova", "crescente", "quarto crescente", "crescente gibosa"];
export const POS = EN
  ? { grounded: "On the ground", submerged: "Underwater", surface: "Water surface", seafloor: "Seafloor", fishing: "Fishing", lava_surface: "Lava surface" }
  : { grounded: "No chão", submerged: "Submerso (debaixo d'água)", surface: "Superfície da água", seafloor: "Fundo do mar", fishing: "Pesca", lava_surface: "Superfície da lava" };
const PROP = EN
  ? { "gender=male": "be male", "gender=female": "be female", male: "be male", female: "be female" }
  : { "gender=male": "ser macho", "gender=female": "ser fêmea", male: "ser macho", female: "ser fêmea" };

export const timeText = (x) => TIME[x] || x;
export const posText = (x) => POS[x] || x || "";

const itemKey = (id) => String(id).replace(/^#?cobblemon:/, "").replace(/^#/, "");
/** Nome de item com ícone e link (quando o item existe nos dados). */
export function itemName(ctx, id, { icon = true } = {}) {
  if (!id) return "";
  const raw = String(id);
  if (raw.startsWith("#")) return `<span class="item-ref">${ic("grid")}${esc(prettyId(raw))}</span>`;
  const key = itemKey(raw);
  const it = ctx.items?.[key];
  const name = it ? loc(it) : prettyId(raw);
  const img = icon ? itemImg(key, it) : "";
  return it ? `<a class="item-ref" href="#/item/${esc(key)}">${img}${esc(name)}</a>` : `<span class="item-ref">${img}${esc(name)}</span>`;
}
/** Item como chip (com quantidade opcional, ex.: "3× minecraft:stick"). */
export function itemChip(ctx, x, cls = "chip item") {
  const m = String(x).match(/^(\d+)×\s*(.+)$/);
  return `<span class="${cls}">${m ? `<b class="qty">${m[1]}×</b>` : ""}${itemName(ctx, m ? m[2] : x)}</span>`;
}

export function monName(ctx, raw) {
  const id = String(raw).split(" ")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
  const p = ctx.dex?.[id];
  const extra = String(raw).split(" ").slice(1).join(" ");
  return p ? `<a href="#/pokemon/${id}">${esc(p.name)}</a>${extra ? ` <small>(${esc(extra)})</small>` : ""}` : esc(raw);
}
export function moveName(ctx, id) {
  const m = ctx.moves?.[id];
  return m ? `<a href="#/move/${esc(id)}">${esc(loc(m))}</a>` : esc(prettyId(id));
}
export function biomeName(ctx, raw) {
  const tag = String(raw);
  if (tag.startsWith("#")) {
    const tg = ctx.biomes?.tags?.[tag.slice(1)];
    return tg ? (EN ? tg.en || tg.name : tg.name) : prettyId(tag);
  }
  const id = tag.replace(/^minecraft:/, "");
  if (EN) return prettyId(id.split("/").pop());
  return ctx.biomes?.names?.[id] || prettyId(id.split("/").pop());
}
export function biomeLink(ctx, raw) {
  return `<a class="chip" href="#/spawns?biome=${encodeURIComponent(raw)}">${esc(biomeName(ctx, raw))}</a>`;
}
export function structureName(ctx, id) {
  const s = ctx.structures?.[String(id).replace(/^#/, "")];
  return s ? loc(s) : prettyId(id);
}
export function structureLink(ctx, id, cls = "chip warn") {
  const key = String(id).replace(/^#/, "");
  const s = ctx.structures?.[key];
  const label = esc(structureName(ctx, id));
  return s ? `<a class="${cls}" href="#/structure/${encodeURIComponent(key)}">${ic("castle")} ${label}</a>` : `<span class="${cls}">${ic("castle")} ${label}</span>`;
}

/** Um requisito de evolução em texto. */
export function reqText(ctx, r) {
  switch (r.variant) {
    case "level": return `${tr("nível", "level")} ${r.minLevel}${r.maxLevel ? `–${r.maxLevel}` : "+"}`;
    case "friendship": return `${tr("amizade", "friendship")} ≥ ${r.amount}`;
    case "time_range": return timeText(r.range);
    case "held_item": return `${tr("segurando", "holding")} ${itemName(ctx, r.itemCondition)}`;
    case "biome": return `${tr("no bioma", "in biome")} ${esc(biomeName(ctx, r.biomeCondition))}`;
    case "has_move": return `${tr("conhecendo", "knowing")} ${moveName(ctx, r.move)}`;
    case "has_move_type": return EN ? `knowing a ${typeName(r.type)}-type move` : `conhecendo um golpe do tipo ${typeName(r.type)}`;
    case "use_move": return EN ? `use ${moveName(ctx, r.move)} ${r.amount}× in battle` : `usar ${moveName(ctx, r.move)} ${r.amount}× em batalha`;
    case "properties": return PROP[r.target] || `${tr("propriedade", "property")}: <span class="mono">${esc(r.target)}</span>`;
    case "property_range": return `${esc(prettyId(r.feature))} ${tr("entre", "between")} ${esc(r.range)}`;
    case "party_member": return EN ? `${r.contains === false ? "without" : "with"} ${monName(ctx, r.target)} in the party` : `${r.contains === false ? "sem" : "com"} ${monName(ctx, r.target)} na equipe`;
    case "stat_compare": return `${statName(r.highStat)} ${tr("maior que", "higher than")} ${statName(r.lowStat)}`;
    case "stat_equal": return `${statName(r.statOne)} ${tr("igual a", "equal to")} ${statName(r.statTwo)}`;
    case "moon_phase": return `${tr("na", "during")} ${MOON[r.moonPhase] || r.moonPhase}`;
    case "weather": return r.isThundering ? tr("durante tempestade", "during a thunderstorm") : r.isRaining ? tr("com chuva", "while raining") : tr("sem chuva", "not raining");
    case "structure": return `${tr("perto da estrutura", "near the structure")} ${structureLink(ctx, r.structureCondition, "")}`;
    case "advancement": return `${tr("ter a conquista", "have the advancement")} ${esc(prettyId(r.requiredAdvancement))}`;
    case "blocks_traveled": return EN ? `walk ${r.amount} blocks with it` : `andar ${r.amount} blocos com ele`;
    case "battle_critical_hits": return EN ? `land ${r.amount} critical hits in one battle` : `acertar ${r.amount} golpes críticos numa batalha`;
    case "recoil": return EN ? `take ${r.amount} recoil damage` : `sofrer ${r.amount} de dano de recuo`;
    case "damage_taken": return EN ? `lose ${r.amount} HP (without fainting)` : `perder ${r.amount} de PV (sem desmaiar)`;
    case "defeat": return `${tr("derrotar", "defeat")} ${r.amount}× ${monName(ctx, r.target)}`;
    case "negate": return `<b>${tr("não", "not")}</b> ${reqText(ctx, r.inner)}`;
    case "any": return (r.possibilities || []).map((x) => reqText(ctx, x)).join(` <b>${tr("ou", "or")}</b> `);
    case "all": return (r.conditions || []).map((x) => reqText(ctx, x)).join(` <b>${tr("e", "and")}</b> `);
    default: return `<span class="mono">${esc(r.variant)}</span>`;
  }
}

/** Uma evolução completa em texto curto. */
export function evoText(ctx, e) {
  const parts = [];
  if (e.variant === "item_interact") parts.push(`${tr("usar", "use")} ${itemName(ctx, e.item)}`);
  else if (e.variant === "trade") parts.push(tr("troca", "trade"));
  else if (e.variant === "level_up" && !(e.req || []).some((r) => r.variant === "level")) parts.push(tr("subir de nível", "level up"));
  for (const r of e.req || []) parts.push(reqText(ctx, r));
  let s = parts.join(", ");
  if (e.consume) s += ` <small>(${tr("consome o item", "consumes the item")})</small>`;
  return s || "—";
}

/** Condições de um spawn como chips. */
export function spawnChips(ctx, s, { links = true } = {}) {
  const c = [];
  const chip = (txt, cls = "", icon = "") => c.push(`<span class="chip ${cls}">${icon ? ic(icon) : ""}${txt}</span>`);
  if (s.time) chip(esc(timeText(s.time)), "", "clock");
  if (s.sky === true) chip(tr("céu aberto", "open sky"));
  if (s.sky === false) chip(tr("sem ver o céu", "no sky view"));
  if (s.minSky != null || s.maxSky != null) {
    if (!(s.minSky === 0 && s.maxSky === 15) && !(s.minSky === 8 && s.maxSky === 15 && s.sky)) chip(`${tr("luz do céu", "sky light")} ${s.minSky ?? 0}–${s.maxSky ?? 15}`);
  }
  if (s.minL != null || s.maxL != null) chip(`${tr("luz", "light")} ${s.minL ?? 0}–${s.maxL ?? 15}`);
  if (s.minY != null || s.maxY != null) chip(`Y ${s.minY ?? "…"} ${tr("a", "to")} ${s.maxY ?? "…"}`);
  if (s.rain === true) chip(tr("chovendo", "raining"), "warn");
  if (s.rain === false) chip(tr("sem chuva", "no rain"));
  if (s.thunder === true) chip(tr("tempestade", "thunderstorm"), "warn");
  if (s.moon != null) chip(esc(typeof s.moon === "number" ? MOON_NUM[s.moon] : MOON[s.moon] || s.moon), "warn");
  if (s.slime) chip(tr("chunk de slime", "slime chunk"), "warn");
  if (s.snack) chip(tr("só com Poké Snack", "Poké Snack only"), "green");
  if (s.lure) chip(`${tr("isca nível", "lure level")} ${s.lure}+`, "green");
  if (s.rod) chip(`${tr("vara", "rod")}: ${esc(prettyId(s.rod))}`, "green");
  if (s.bait) chip(`${tr("isca", "bait")}: ${links ? itemName(ctx, s.bait) : esc(prettyId(s.bait))}`, "green");
  for (const st of s.str || []) c.push(links ? structureLink(ctx, st) : `<span class="chip warn">${ic("castle")}${esc(structureName(ctx, st))}</span>`);
  for (const st of s.nstr || []) chip(`${tr("fora de", "outside")} ${esc(structureName(ctx, st))}`, "red");
  if (s.blocks?.length) chip(`${tr("perto de", "near")}: ${s.blocks.map((b) => esc(prettyId(b))).join(", ")}`);
  if (s.base?.length) chip(`${tr("sobre", "on")}: ${s.base.map((b) => esc(prettyId(b))).join(", ")}`);
  for (const p of s.pre || []) chip(esc(prettyId(p)));
  return c.join(" ");
}

export function multText(m) {
  const cnd = m.c || {};
  const conds = [];
  if (cnd.isThundering) conds.push(tr("tempestade", "thunderstorm"));
  if (cnd.isRaining) conds.push(tr("chuva", "rain"));
  if (cnd.isPokeSnack) conds.push("Poké Snack");
  if (cnd.timeRange) conds.push(timeText(cnd.timeRange));
  if (cnd.biomes) conds.push(tr("biomas específicos", "specific biomes"));
  if (cnd.moonPhase != null) conds.push(tr("fase da lua", "moon phase"));
  if (!conds.length) conds.push(tr("condição especial", "special condition"));
  return `×${m.x} ${tr("com", "with")} ${conds.join(", ")}`;
}

const BUCKET_COLOR = { common: "#5b6b82", uncommon: "#2f9e61", rare: "#3570d6", "ultra-rare": "#a646d8", boss: "#d64646" };
export function spawnBlock(ctx, s, { showMon = false } = {}) {
  return `<div class="spawn-item" style="--bc:${BUCKET_COLOR[s.b] || "var(--line)"}">
    <div class="row">
      ${showMon ? monName(ctx, s.p + (s.asp ? " " + s.asp : "")) : s.asp ? `<span class="chip violet">${esc(s.asp)}</span>` : ""}
      ${bucket(s.b)}
      <span class="chip">${t("lv")} ${esc(s.lv || "?")}</span>
      <span class="chip">${ic("pin")}${esc(posText(s.pos))}</span>
      <span class="chip" title="${esc(t("weight_tip"))}">${t("weight")} ${s.w}</span>
    </div>
    ${s.bio?.length ? `<div class="chips" style="margin-bottom:6px"><span class="sub">${t("biomes")}</span> ${s.bio.map((b) => biomeLink(ctx, b)).join(" ")}</div>` : ""}
    ${s.nbio?.length ? `<div class="chips" style="margin-bottom:6px"><span class="sub">${t("except")}</span> ${s.nbio.map((b) => `<span class="chip red">${esc(biomeName(ctx, b))}</span>`).join(" ")}</div>` : ""}
    <div class="chips">${spawnChips(ctx, s)}</div>
    ${s.mult?.length ? `<div class="chips" style="margin-top:6px">${s.mult.map((m) => `<span class="chip green">${esc(multText(m))}</span>`).join(" ")}</div>` : ""}
  </div>`;
}

/** Condições de um spawn como uma linha compacta, separada por pontos. */
export function spawnMeta(ctx, s, { pos = true } = {}) {
  const parts = [`<b>${t("lv")} ${esc(s.lv || "?")}</b>`];
  if (pos && s.pos) parts.push(esc(posText(s.pos)));
  if (s.asp) parts.push(`<span class="violet-t">${esc(s.asp)}</span>`);
  const tmp = document.createElement("div");
  tmp.innerHTML = spawnChips(ctx, { ...s, str: [] }, { links: false });
  for (const c of tmp.children) parts.push(esc(c.textContent.trim()));
  return parts.map((x) => `<span>${x}</span>`).join("");
}
/** Card de Pokémon com as regras de spawn (lista de spawns, estruturas…). */
export function spawnCard(ctx, d, rules, { max = 3, pos = true, empty = "" } = {}) {
  const bs = [...new Set(rules.map((r) => r.b))];
  return `<a class="spawn-card" href="#/pokemon/${d.id}" style="--tc:var(--t-${d.types[0]})">
    <div class="sc-head">${monImg(d, "", d.name)}<div class="sc-title"><b>${esc(d.name)}</b><span class="types">${typesPlain(d.types)}</span></div>
      <div class="sc-buckets">${bs.map((b) => bucket(b)).join("")}</div></div>
    ${rules.length ? `<ul class="sc-rules">${rules.slice(0, max).map((r) => `<li style="--bc:${BUCKET_COLOR[r.b] || "var(--line)"}"><div class="meta">${spawnMeta(ctx, r, { pos })}</div></li>`).join("")}</ul>` : empty ? `<p class="sc-empty">${empty}</p>` : ""}
    ${rules.length > max ? `<small class="muted sc-more">${t("more_rules", { n: rules.length - max })}</small>` : ""}
  </a>`;
}

/** Verifica se um spawn acontece num bioma (id vanilla ou tag "#..."). */
export function spawnMatchesBiome(ctx, s, biome) {
  if (!biome) return true;
  const inList = (list) => (list || []).some((b) => {
    if (b === biome) return true;
    if (biome.startsWith("#")) return false;
    const id = biome.replace(/^minecraft:/, "");
    if (b.startsWith("#")) return (ctx.biomes.tags[b.slice(1)]?.biomes || []).includes(id);
    return b.replace(/^minecraft:/, "") === id;
  });
  if (!s.bio?.length) return false;
  return inList(s.bio) && !inList(s.nbio);
}

/** Multiplicador de dano recebido para cada tipo atacante (tabela do Showdown). */
export function effectiveness(typechart, defTypes) {
  const out = {};
  for (const a of Object.keys(typechart)) {
    let m = 1;
    const A = a.charAt(0).toUpperCase() + a.slice(1);
    for (const d of defTypes) {
      const v = typechart[d]?.[A];
      m *= v === 1 ? 2 : v === 2 ? 0.5 : v === 3 ? 0 : 1;
    }
    out[a] = m;
  }
  return out;
}
export const multClass = (m) => (m === 4 ? "x4" : m === 2 ? "x2" : m === 0.5 ? "x05" : m === 0.25 ? "x025" : m === 0 ? "x0" : "");
export const multLabel = (m) => (m === 0.5 ? "½" : m === 0.25 ? "¼" : String(m)) + "×";

// ---------------------------------------------------------------- onde encontrar itens
const RAR = { common: ["comum", "common"], uncommon: ["incomum", "uncommon"], rare: ["rara", "rare"], epic: ["épica", "epic"], legendary: ["lendária", "legendary"] };
const rar = (x) => (RAR[x] ? RAR[x][EN ? 1 : 0] : prettyId(x));
/** Classifica uma tabela de loot em [ícone, texto html, grupo] (ou null para sub-tabelas genéricas). */
export function lootSource(ctx, [table, st]) {
  const [ns, path = ""] = String(table).split(":");
  const seg = path.split("/");
  if (st && ctx.structures?.[st]) return ["chest", structureLink(ctx, st, "chip warn"), "st"];
  if (seg.includes("sets") || ns === "cobblemon" && seg[0] === "injection") return null;
  if (ns === "cobblemonraiddens") return ["shield", `${tr("Raid Den", "Raid Den")} · ${tr("nível", "tier")} ${esc((seg.pop() || "").replace(/^tier_/, "").replace(/_/g, " "))}`, "raid"];
  if (ns === "rctmod" && seg[0] === "trainers") return ["trade", `${tr("Recompensa do treinador", "Trainer reward")}: <b>${esc(prettyId(seg.pop()))}</b>`, "trainer"];
  if (ns === "rctmod") return ["trade", `${tr("Recompensa de treinadores (RCT)", "Trainer rewards (RCT)")} · ${esc(rar(seg[1]))}${seg[1] === "team_rocket" ? "" : ""}`, "trainer"];
  if (seg.includes("archaeology")) return ["bone", `${tr("Arqueologia (pincel)", "Archaeology (brush)")}: ${esc(prettyId(seg.pop()))}`, "dig"];
  if (ns === "cobblemon" && seg[0] === "fossils") return ["bone", `${tr("Fósseis", "Fossils")} · ${esc(rar(seg[1]))}`, "dig"];
  if (ns === "cobblemon" && seg[0] === "fishing") return ["wave", tr("Pesca com Poké Rod (tesouro)", "Poké Rod fishing (treasure)"), "other"];
  if (ns === "cobblemon" && seg[0] === "alpha") return ["crown", tr("Recompensa de Pokémon Alfa", "Alpha Pokémon reward"), "other"];
  if (ns === "cobblemon" && seg[0] === "villages") return ["village", tr("Baús do Pokécenter das vilas", "Village Pokécenter chests"), "st"];
  if (ns === "cobblemon" && (seg[0] === "ruins" || seg[0] === "shipwreck_coves")) return ["ruins", `${seg[0] === "ruins" ? tr("Ruínas do Cobblemon", "Cobblemon ruins") : tr("Enseadas de naufrágio", "Shipwreck coves")} · ${esc(seg[1] === "gilded_chests" ? tr("baú dourado", "gilded chest") : rar(seg[1]))}`, "st"];
  if (ns === "minecraft" && seg[0] === "cobblemon") return ["chest", `${tr("Baús de estruturas do mundo", "World structure chests")} <small class="muted">(${esc(prettyId(seg[1]))})</small>`, "st"];
  if (ns === "minecraft" && seg[0] === "chests") return ["chest", `${tr("Baú", "Chest")}: ${esc(prettyId(seg.slice(1).join(" ")))}`, "st"];
  return ["chest", `${esc(prettyId(seg.slice(-2).join(" ")))} <small class="muted mono">${esc(ns)}</small>`, "st"];
}
export const lootRows = (ctx, loot = []) => {
  const seen = new Set();
  return loot.map((l) => lootSource(ctx, l)).filter((r) => r && !seen.has(r[1]) && seen.add(r[1]));
};
const RECIPE_TYPE = { shaped: ["Bancada de trabalho", "Crafting table"], shapeless: ["Bancada de trabalho", "Crafting table"], smithing_transform_: [], crafting_shaped: ["Bancada de trabalho", "Crafting table"], crafting_shapeless: ["Bancada de trabalho", "Crafting table"], smelting: ["Fornalha", "Furnace"], blasting: ["Alto-forno", "Blast furnace"], smoking: ["Defumador", "Smoker"], campfire_cooking: ["Fogueira", "Campfire"], smithing_transform: ["Mesa de ferraria", "Smithing table"], stonecutting: ["Cortador de pedras", "Stonecutter"], cooking_pot: ["Panela de cozinhar", "Cooking pot"], cooking_pot_shapeless: ["Panela de cozinhar", "Cooking pot"] };
export function recipeWhere(type) {
  const k = String(type || "").split(":").pop();
  return RECIPE_TYPE[k] ? RECIPE_TYPE[k][EN ? 1 : 0] : prettyId(k);
}
/** Arbustos naturais de uma fruta (spawnConditions). */
export function berryGrove(ctx, b) {
  const out = [];
  for (const s of b?.spawn || []) {
    const v = String(s.variant || "").split(":").pop();
    const size = s.minGroveSize ? ` <small class="muted">· ${tr("grupos de", "groves of")} ${s.minGroveSize === s.maxGroveSize ? s.minGroveSize : `${s.minGroveSize}–${s.maxGroveSize}`}</small>` : "";
    if (v === "all_biome") out.push(`${tr("Arbustos naturais em <b>qualquer bioma</b>", "Wild bushes in <b>any biome</b>")}${size}`);
    else if (v === "preferred_biome") out.push(`${tr("Arbustos naturais nos biomas preferidos", "Wild bushes in preferred biomes")}: ${(b.biomes || []).map((x) => biomeLink(ctx, "#" + x)).join(" ") || "—"}${size}`);
    else if (v === "specific_biome") out.push(`${tr("Arbustos naturais só em", "Wild bushes only in")} ${biomeLink(ctx, s.biome?.startsWith("#") || s.biome?.includes("is_") ? "#" + s.biome.replace(/^#/, "") : s.biome)}${size}`);
  }
  return out;
}

// ---------------------------------------------------------------- receita desenhada como no jogo
const STATION = {
  shaped: ["table", ["Bancada de trabalho", "Crafting table"]], shapeless: ["table", ["Bancada de trabalho", "Crafting table"]],
  smelting: ["furnace", ["Fornalha", "Furnace"]], blasting: ["furnace", ["Alto-forno", "Blast furnace"]], smoking: ["furnace", ["Defumador", "Smoker"]], campfire_cooking: ["furnace", ["Fogueira", "Campfire"]],
  smithing_transform: ["smith", ["Mesa de ferraria", "Smithing table"]], stonecutting: ["cutter", ["Cortador de pedras", "Stonecutter"]],
};
function slot(ctx, ref, rep, { big = false, n } = {}) {
  if (!ref) return `<span class="slot${big ? " big" : ""}"></span>`;
  const isTag = ref.startsWith("#");
  const show = isTag ? rep?.[ref] : ref;
  const key = show ? String(show).replace(/^cobblemon:/, "") : null;
  const it = key ? ctx.items?.[key] : null;
  const name = isTag ? `${tr("Qualquer item de", "Any item from")}: ${prettyId(ref)}` : it ? loc(it) : prettyId(ref);
  const inner = (key ? itemImg(key, it) : `<i class="ii ii-none"></i>`) + (isTag ? `<span class="tag-mark">#</span>` : "") + (n > 1 ? `<span class="cnt">${n}</span>` : "");
  return it && !isTag ? `<a class="slot${big ? " big" : ""}" href="#/item/${esc(key)}" data-tip="${esc(name)}">${inner}</a>` : `<span class="slot${big ? " big" : ""}" data-tip="${esc(name)}">${inner}</span>`;
}
/** Desenha a receita na "interface" da estação (bancada, fornalha, ferraria…). */
export function craftGui(ctx, r, resultKey) {
  if (!r) return "";
  const t0 = String(r.type || "").split(":").pop();
  const [kind, label] = STATION[t0] || (/cooking_pot/.test(t0) ? ["table", ["Panela de cozinhar", "Cooking pot"]] : ["table", [prettyId(t0), prettyId(t0)]]);
  const res = slot(ctx, resultKey, null, { big: true, n: r.n });
  const arrow = `<span class="gui-arrow"></span>`;
  let body;
  if (kind === "furnace") body = `<div class="gui-furnace"><div class="col">${slot(ctx, (r.ing || r.grid?.filter(Boolean) || [])[0], r.rep)}<span class="gui-flame"></span><span class="slot fuel" data-tip="${esc(tr("Combustível", "Fuel"))}">${itemImg("minecraft:coal", null)}</span></div>${arrow}${res}</div>`;
  else if (kind === "smith") body = `<div class="gui-row">${(r.smith || []).map((x) => slot(ctx, x, r.rep)).join("")}${arrow}${res}</div>`;
  else if (kind === "cutter") body = `<div class="gui-row">${slot(ctx, (r.ing || [])[0], r.rep)}${arrow}${res}</div>`;
  else {
    const cells = r.grid || [...(r.ing || []), ...Array(9).fill(null)].slice(0, 9);
    body = `<div class="gui-row"><div class="gui-grid">${cells.map((x) => slot(ctx, x, r.rep)).join("")}</div>${arrow}${res}</div>`;
  }
  const note = t0 === "shapeless" || (/cooking_pot_shapeless/.test(t0)) ? tr("Sem formato fixo: os itens podem ficar em qualquer posição.", "Shapeless: items can go in any slot.")
    : kind === "table" && r.grid ? tr("Coloque os itens exatamente nesta posição.", "Place the items exactly in this layout.") : "";
  return `<div class="mc-gui"><div class="gui-title">${esc(label[EN ? 1 : 0])}</div>${body}</div>${note ? `<p class="gui-note">${note}</p>` : ""}`;
}
