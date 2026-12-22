// Traduz as regras do Cobblemon (requisitos de evolução, condições de spawn, loot, receitas) para JSX (PT ou EN).
import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { EN, tr, t, loc } from "./i18n";
import { Ic } from "./icons";
import { prettyId, typeName, statName, Bucket, BUCKET_COLOR, ItemImg, MonImg, Types, cssVars } from "./ui";
import type { Any, Ctx, Mon } from "./data";

const TIME: Record<string, string> = EN
  ? { day: "day", night: "night", dawn: "dawn", dusk: "dusk", twilight: "twilight", morning: "morning", noon: "noon", afternoon: "afternoon", midnight: "midnight" }
  : { day: "de dia", night: "à noite", dawn: "ao amanhecer", dusk: "ao entardecer", twilight: "no crepúsculo", morning: "de manhã", noon: "ao meio-dia", afternoon: "à tarde", midnight: "à meia-noite" };
const MOON: Record<string, string> = EN
  ? { FULL_MOON: "full moon", NEW_MOON: "new moon", WANING_GIBBOUS: "waning gibbous", WAXING_GIBBOUS: "waxing gibbous", FIRST_QUARTER: "first quarter", LAST_QUARTER: "last quarter", WANING_CRESCENT: "waning crescent", WAXING_CRESCENT: "waxing crescent" }
  : { FULL_MOON: "lua cheia", NEW_MOON: "lua nova", WANING_GIBBOUS: "lua minguante gibosa", WAXING_GIBBOUS: "lua crescente gibosa", FIRST_QUARTER: "quarto crescente", LAST_QUARTER: "quarto minguante", WANING_CRESCENT: "lua minguante", WAXING_CRESCENT: "lua crescente" };
const MOON_NUM = EN
  ? ["full moon", "waning gibbous", "last quarter", "waning crescent", "new moon", "waxing crescent", "first quarter", "waxing gibbous"]
  : ["lua cheia", "minguante gibosa", "quarto minguante", "minguante", "lua nova", "crescente", "quarto crescente", "crescente gibosa"];
export const POS: Record<string, string> = EN
  ? { grounded: "On the ground", submerged: "Underwater", surface: "Water surface", seafloor: "Seafloor", fishing: "Fishing", lava_surface: "Lava surface" }
  : { grounded: "No chão", submerged: "Submerso (debaixo d'água)", surface: "Superfície da água", seafloor: "Fundo do mar", fishing: "Pesca", lava_surface: "Superfície da lava" };
const PROP: Record<string, string> = EN
  ? { "gender=male": "be male", "gender=female": "be female", male: "be male", female: "be female" }
  : { "gender=male": "ser macho", "gender=female": "ser fêmea", male: "ser macho", female: "ser fêmea" };

export const timeText = (x: string) => TIME[x] || x;
export const posText = (x?: string) => (x ? POS[x] || x : "");

/** Junta nós com um separador. */
export const join = (nodes: ReactNode[], sep: ReactNode = " ") => nodes.map((n, i) => <Fragment key={i}>{i > 0 && sep}{n}</Fragment>);

const itemKey = (id: string) => String(id).replace(/^#?cobblemon:/, "").replace(/^#/, "");
/** Nome de item com ícone e link (quando o item existe nos dados). */
export function ItemName({ ctx, id, icon = true }: { ctx: Ctx; id?: string; icon?: boolean }) {
  if (!id) return null;
  const raw = String(id);
  if (raw.startsWith("#")) return <span className="item-ref"><Ic n="grid" />{prettyId(raw)}</span>;
  const key = itemKey(raw);
  const it = ctx.items?.[key];
  const name = it ? loc(it) : prettyId(raw);
  const img = icon ? <ItemImg k={key} it={it} /> : null;
  return it ? <Link className="item-ref" to={`/item/${key}`}>{img}{name}</Link> : <span className="item-ref">{img}{name}</span>;
}
/** Item como chip (com quantidade opcional, ex.: "3× minecraft:stick"). */
export function ItemChip({ ctx, x, className = "chip item" }: { ctx: Ctx; x: string; className?: string }) {
  const m = String(x).match(/^(\d+)×\s*(.+)$/);
  return <span className={className}>{m && <b className="qty">{m[1]}×</b>}<ItemName ctx={ctx} id={m ? m[2] : x} /></span>;
}

export function MonName({ ctx, raw }: { ctx: Ctx; raw: string }) {
  const id = String(raw).split(" ")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
  const p = ctx.dex?.[id];
  const extra = String(raw).split(" ").slice(1).join(" ");
  return p ? <><Link to={`/pokemon/${id}`}>{p.name}</Link>{extra && <> <small>({extra})</small></>}</> : <>{raw}</>;
}
export function MoveName({ ctx, id }: { ctx: Ctx; id: string }) {
  const m = ctx.moves?.[id];
  return m ? <Link to={`/move/${id}`}>{loc(m)}</Link> : <>{prettyId(id)}</>;
}
export function biomeName(ctx: Ctx, raw: string) {
  const tag = String(raw);
  if (tag.startsWith("#")) {
    const tg = ctx.biomes?.tags?.[tag.slice(1)];
    return tg ? (EN ? tg.en || tg.name : tg.name) : prettyId(tag);
  }
  const id = tag.replace(/^minecraft:/, "");
  if (EN) return prettyId(id.split("/").pop());
  return ctx.biomes?.names?.[id] || prettyId(id.split("/").pop());
}
export const BiomeLink = ({ ctx, raw }: { ctx: Ctx; raw: string }) =>
  <Link className="chip" to={`/spawns?biome=${encodeURIComponent(raw)}`}>{biomeName(ctx, raw)}</Link>;
export function structureName(ctx: Ctx, id: string) {
  const s = ctx.structures?.[String(id).replace(/^#/, "")];
  return s ? loc(s) : prettyId(id);
}
export function StructureLink({ ctx, id, className = "chip warn" }: { ctx: Ctx; id: string; className?: string }) {
  const key = String(id).replace(/^#/, "");
  const s = ctx.structures?.[key];
  const label = structureName(ctx, id);
  return s
    ? <Link className={className} to={`/structure/${encodeURIComponent(key)}`}><Ic n="castle" /> {label}</Link>
    : <span className={className}><Ic n="castle" /> {label}</span>;
}

/** Um requisito de evolução. */
export function Req({ ctx, r }: { ctx: Ctx; r: Any }): ReactNode {
  switch (r.variant) {
    case "level": return `${tr("nível", "level")} ${r.minLevel}${r.maxLevel ? `–${r.maxLevel}` : "+"}`;
    case "friendship": return `${tr("amizade", "friendship")} ≥ ${r.amount}`;
    case "time_range": return timeText(r.range);
    case "held_item": return <>{tr("segurando", "holding")} <ItemName ctx={ctx} id={r.itemCondition} /></>;
    case "biome": return `${tr("no bioma", "in biome")} ${biomeName(ctx, r.biomeCondition)}`;
    case "has_move": return <>{tr("conhecendo", "knowing")} <MoveName ctx={ctx} id={r.move} /></>;
    case "has_move_type": return EN ? `knowing a ${typeName(r.type)}-type move` : `conhecendo um golpe do tipo ${typeName(r.type)}`;
    case "use_move": return EN ? <>use <MoveName ctx={ctx} id={r.move} /> {r.amount}× in battle</> : <>usar <MoveName ctx={ctx} id={r.move} /> {r.amount}× em batalha</>;
    case "properties": return PROP[r.target] || <>{tr("propriedade", "property")}: <span className="mono">{r.target}</span></>;
    case "property_range": return `${prettyId(r.feature)} ${tr("entre", "between")} ${r.range}`;
    case "party_member": return EN
      ? <>{r.contains === false ? "without" : "with"} <MonName ctx={ctx} raw={r.target} /> in the party</>
      : <>{r.contains === false ? "sem" : "com"} <MonName ctx={ctx} raw={r.target} /> na equipe</>;
    case "stat_compare": return `${statName(r.highStat)} ${tr("maior que", "higher than")} ${statName(r.lowStat)}`;
    case "stat_equal": return `${statName(r.statOne)} ${tr("igual a", "equal to")} ${statName(r.statTwo)}`;
    case "moon_phase": return `${tr("na", "during")} ${MOON[r.moonPhase] || r.moonPhase}`;
    case "weather": return r.isThundering ? tr("durante tempestade", "during a thunderstorm") : r.isRaining ? tr("com chuva", "while raining") : tr("sem chuva", "not raining");
    case "structure": return <>{tr("perto da estrutura", "near the structure")} <StructureLink ctx={ctx} id={r.structureCondition} className="" /></>;
    case "advancement": return `${tr("ter a conquista", "have the advancement")} ${prettyId(r.requiredAdvancement)}`;
    case "blocks_traveled": return EN ? `walk ${r.amount} blocks with it` : `andar ${r.amount} blocos com ele`;
    case "battle_critical_hits": return EN ? `land ${r.amount} critical hits in one battle` : `acertar ${r.amount} golpes críticos numa batalha`;
    case "recoil": return EN ? `take ${r.amount} recoil damage` : `sofrer ${r.amount} de dano de recuo`;
    case "damage_taken": return EN ? `lose ${r.amount} HP (without fainting)` : `perder ${r.amount} de PV (sem desmaiar)`;
    case "defeat": return <>{tr("derrotar", "defeat")} {r.amount}× <MonName ctx={ctx} raw={r.target} /></>;
    case "negate": return <><b>{tr("não", "not")}</b> <Req ctx={ctx} r={r.inner} /></>;
    case "any": return join((r.possibilities || []).map((x: Any, i: number) => <Req key={i} ctx={ctx} r={x} />), <> <b>{tr("ou", "or")}</b> </>);
    case "all": return join((r.conditions || []).map((x: Any, i: number) => <Req key={i} ctx={ctx} r={x} />), <> <b>{tr("e", "and")}</b> </>);
    default: return <span className="mono">{r.variant}</span>;
  }
}

/** Uma evolução completa em texto curto. */
export function Evo({ ctx, e }: { ctx: Ctx; e: Any }) {
  const parts: ReactNode[] = [];
  if (e.variant === "item_interact") parts.push(<>{tr("usar", "use")} <ItemName ctx={ctx} id={e.item} /></>);
  else if (e.variant === "trade") parts.push(tr("troca", "trade"));
  else if (e.variant === "level_up" && !(e.req || []).some((r: Any) => r.variant === "level")) parts.push(tr("subir de nível", "level up"));
  for (const r of e.req || []) parts.push(<Req ctx={ctx} r={r} />);
  if (!parts.length) return <>—</>;
  return <>{join(parts, ", ")}{e.consume && <> <small>({tr("consome o item", "consumes the item")})</small></>}</>;
}

/** Condições de um spawn: lista de [conteúdo, classe, ícone, texto simples]. */
type ChipSpec = { node: ReactNode; text: string; cls?: string; icon?: string; raw?: boolean };
function spawnChipList(ctx: Ctx, s: Any, links = true): ChipSpec[] {
  const c: ChipSpec[] = [];
  const chip = (text: string, cls = "", icon = "") => c.push({ node: text, text, cls, icon });
  if (s.time) chip(timeText(s.time), "", "clock");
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
  if (s.moon != null) chip(typeof s.moon === "number" ? MOON_NUM[s.moon] : MOON[s.moon] || s.moon, "warn");
  if (s.slime) chip(tr("chunk de slime", "slime chunk"), "warn");
  if (s.snack) chip(tr("só com Poké Snack", "Poké Snack only"), "green");
  if (s.lure) chip(`${tr("isca nível", "lure level")} ${s.lure}+`, "green");
  if (s.rod) chip(`${tr("vara", "rod")}: ${prettyId(s.rod)}`, "green");
  if (s.bait) c.push({ node: <>{tr("isca", "bait")}: {links ? <ItemName ctx={ctx} id={s.bait} /> : prettyId(s.bait)}</>, text: `${tr("isca", "bait")}: ${prettyId(s.bait)}`, cls: "green" });
  for (const st of s.str || []) c.push(links
    ? { node: <StructureLink ctx={ctx} id={st} />, text: structureName(ctx, st), raw: true }
    : { node: structureName(ctx, st), text: structureName(ctx, st), cls: "warn", icon: "castle" });
  for (const st of s.nstr || []) chip(`${tr("fora de", "outside")} ${structureName(ctx, st)}`, "red");
  if (s.blocks?.length) chip(`${tr("perto de", "near")}: ${s.blocks.map((b: string) => prettyId(b)).join(", ")}`);
  if (s.base?.length) chip(`${tr("sobre", "on")}: ${s.base.map((b: string) => prettyId(b)).join(", ")}`);
  for (const p of s.pre || []) chip(prettyId(p));
  return c;
}
export function SpawnChips({ ctx, s, links = true }: { ctx: Ctx; s: Any; links?: boolean }) {
  return <>{join(spawnChipList(ctx, s, links).map((c) => (c.raw ? c.node : <span className={`chip ${c.cls || ""}`}>{c.icon && <Ic n={c.icon} />}{c.node}</span>)))}</>;
}

export function multText(m: Any) {
  const cnd = m.c || {};
  const conds: string[] = [];
  if (cnd.isThundering) conds.push(tr("tempestade", "thunderstorm"));
  if (cnd.isRaining) conds.push(tr("chuva", "rain"));
  if (cnd.isPokeSnack) conds.push("Poké Snack");
  if (cnd.timeRange) conds.push(timeText(cnd.timeRange));
  if (cnd.biomes) conds.push(tr("biomas específicos", "specific biomes"));
  if (cnd.moonPhase != null) conds.push(tr("fase da lua", "moon phase"));
  if (!conds.length) conds.push(tr("condição especial", "special condition"));
  return `×${m.x} ${tr("com", "with")} ${conds.join(", ")}`;
}

export function SpawnBlock({ ctx, s, showMon = false }: { ctx: Ctx; s: Any; showMon?: boolean }) {
  return (
    <div className="spawn-item" style={cssVars({ "--bc": BUCKET_COLOR[s.b] || "var(--line)" })}>
      <div className="row">
        {showMon ? <MonName ctx={ctx} raw={s.p + (s.asp ? " " + s.asp : "")} /> : s.asp ? <span className="chip violet">{s.asp}</span> : null}
        {" "}<Bucket b={s.b} />{" "}
        <span className="chip">{t("lv")} {s.lv || "?"}</span>{" "}
        <span className="chip"><Ic n="pin" />{posText(s.pos)}</span>{" "}
        <span className="chip" title={t("weight_tip")}>{t("weight")} {s.w}</span>
      </div>
      {s.bio?.length > 0 && <div className="chips" style={{ marginBottom: 6 }}><span className="sub">{t("biomes")}</span> {join(s.bio.map((b: string) => <BiomeLink ctx={ctx} raw={b} />))}</div>}
      {s.nbio?.length > 0 && <div className="chips" style={{ marginBottom: 6 }}><span className="sub">{t("except")}</span> {join(s.nbio.map((b: string) => <span className="chip red">{biomeName(ctx, b)}</span>))}</div>}
      <div className="chips"><SpawnChips ctx={ctx} s={s} /></div>
      {s.mult?.length > 0 && <div className="chips" style={{ marginTop: 6 }}>{join(s.mult.map((m: Any) => <span className="chip green">{multText(m)}</span>))}</div>}
    </div>
  );
}

/** Condições de um spawn como uma linha compacta. */
export function SpawnMeta({ ctx, s, pos = true }: { ctx: Ctx; s: Any; pos?: boolean }) {
  const parts: ReactNode[] = [<b>{t("lv")} {s.lv || "?"}</b>];
  if (pos && s.pos) parts.push(posText(s.pos));
  if (s.asp) parts.push(<span className="violet-t">{s.asp}</span>);
  for (const c of spawnChipList(ctx, { ...s, str: [] }, false)) parts.push(c.text);
  return <>{parts.map((x, i) => <span key={i}>{x}</span>)}</>;
}
/** Card de Pokémon com as regras de spawn. */
export function SpawnCard({ ctx, d, rules, max = 3, pos = true, empty = "" }: { ctx: Ctx; d: Mon; rules: Any[]; max?: number; pos?: boolean; empty?: string }) {
  const bs = [...new Set(rules.map((r) => r.b))];
  return (
    <Link className="spawn-card" to={`/pokemon/${d.id}`} style={cssVars({ "--tc": `var(--t-${d.types[0]})` })}>
      <div className="sc-head">
        <MonImg p={d} alt={d.name} />
        <div className="sc-title"><b>{d.name}</b><span className="types"><Types list={d.types} link={false} /></span></div>
        <div className="sc-buckets">{bs.map((b) => <Bucket key={b} b={b} />)}</div>
      </div>
      {rules.length > 0
        ? <ul className="sc-rules">{rules.slice(0, max).map((r, i) => <li key={i} style={cssVars({ "--bc": BUCKET_COLOR[r.b] || "var(--line)" })}><div className="meta"><SpawnMeta ctx={ctx} s={r} pos={pos} /></div></li>)}</ul>
        : empty ? <p className="sc-empty">{empty}</p> : null}
      {rules.length > max && <small className="muted sc-more">{t("more_rules", { n: rules.length - max })}</small>}
    </Link>
  );
}

/** Verifica se um spawn acontece num bioma (id vanilla ou tag "#..."). */
export function spawnMatchesBiome(ctx: Ctx, s: Any, biome: string) {
  if (!biome) return true;
  const inList = (list: string[]) => (list || []).some((b) => {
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
export function effectiveness(typechart: Any, defTypes: string[]) {
  const out: Record<string, number> = {};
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
export const multClass = (m: number) => (m === 4 ? "x4" : m === 2 ? "x2" : m === 0.5 ? "x05" : m === 0.25 ? "x025" : m === 0 ? "x0" : "");
export const multLabel = (m: number) => (m === 0.5 ? "½" : m === 0.25 ? "¼" : String(m)) + "×";

// ---------------------------------------------------------------- onde encontrar itens
const RAR: Record<string, [string, string]> = { common: ["comum", "common"], uncommon: ["incomum", "uncommon"], rare: ["rara", "rare"], epic: ["épica", "epic"], legendary: ["lendária", "legendary"] };
const rar = (x: string) => (RAR[x] ? RAR[x][EN ? 1 : 0] : prettyId(x));
export type LootRow = { icon: string; node: ReactNode; key: string; group: string };
/** Classifica uma tabela de loot (ou null para sub-tabelas genéricas). */
export function lootSource(ctx: Ctx, [table, st]: [string, string?]): LootRow | null {
  const [ns, path = ""] = String(table).split(":");
  const seg = path.split("/");
  const row = (icon: string, node: ReactNode, key: string, group: string): LootRow => ({ icon, node, key, group });
  if (st && ctx.structures?.[st]) return row("chest", <StructureLink ctx={ctx} id={st} />, "st:" + st, "st");
  if (seg.includes("sets") || (ns === "cobblemon" && seg[0] === "injection")) return null;
  if (ns === "cobblemonraiddens") { const tier = (seg.pop() || "").replace(/^tier_/, "").replace(/_/g, " "); return row("shield", `Raid Den · ${tr("nível", "tier")} ${tier}`, "raid:" + tier, "raid"); }
  if (ns === "rctmod" && seg[0] === "trainers") { const n = prettyId(seg.pop()); return row("trade", <>{tr("Recompensa do treinador", "Trainer reward")}: <b>{n}</b></>, "tr:" + n, "trainer"); }
  if (ns === "rctmod") return row("trade", `${tr("Recompensa de treinadores (RCT)", "Trainer rewards (RCT)")} · ${rar(seg[1])}`, "rct:" + seg[1], "trainer");
  if (seg.includes("archaeology")) { const n = prettyId(seg.pop()); return row("bone", `${tr("Arqueologia (pincel)", "Archaeology (brush)")}: ${n}`, "arch:" + n, "dig"); }
  if (ns === "cobblemon" && seg[0] === "fossils") return row("bone", `${tr("Fósseis", "Fossils")} · ${rar(seg[1])}`, "fos:" + seg[1], "dig");
  if (ns === "cobblemon" && seg[0] === "fishing") return row("wave", tr("Pesca com Poké Rod (tesouro)", "Poké Rod fishing (treasure)"), "fish", "other");
  if (ns === "cobblemon" && seg[0] === "alpha") return row("crown", tr("Recompensa de Pokémon Alfa", "Alpha Pokémon reward"), "alpha", "other");
  if (ns === "cobblemon" && seg[0] === "villages") return row("village", tr("Baús do Pokécenter das vilas", "Village Pokécenter chests"), "vil", "st");
  if (ns === "cobblemon" && (seg[0] === "ruins" || seg[0] === "shipwreck_coves")) {
    const txt = `${seg[0] === "ruins" ? tr("Ruínas do Cobblemon", "Cobblemon ruins") : tr("Enseadas de naufrágio", "Shipwreck coves")} · ${seg[1] === "gilded_chests" ? tr("baú dourado", "gilded chest") : rar(seg[1])}`;
    return row("ruins", txt, txt, "st");
  }
  if (ns === "minecraft" && seg[0] === "cobblemon") return row("chest", <>{tr("Baús de estruturas do mundo", "World structure chests")} <small className="muted">({prettyId(seg[1])})</small></>, "mcc:" + seg[1], "st");
  if (ns === "minecraft" && seg[0] === "chests") { const n = prettyId(seg.slice(1).join(" ")); return row("chest", `${tr("Baú", "Chest")}: ${n}`, "chest:" + n, "st"); }
  const n = prettyId(seg.slice(-2).join(" "));
  return row("chest", <>{n} <small className="muted mono">{ns}</small></>, `${ns}:${n}`, "st");
}
export const lootRows = (ctx: Ctx, loot: [string, string?][] = []) => {
  const seen = new Set<string>();
  return loot.map((l) => lootSource(ctx, l)).filter((r): r is LootRow => !!r && !seen.has(r.key) && !!seen.add(r.key));
};
const RECIPE_TYPE: Record<string, [string, string]> = { shaped: ["Bancada de trabalho", "Crafting table"], shapeless: ["Bancada de trabalho", "Crafting table"], crafting_shaped: ["Bancada de trabalho", "Crafting table"], crafting_shapeless: ["Bancada de trabalho", "Crafting table"], smelting: ["Fornalha", "Furnace"], blasting: ["Alto-forno", "Blast furnace"], smoking: ["Defumador", "Smoker"], campfire_cooking: ["Fogueira", "Campfire"], smithing_transform: ["Mesa de ferraria", "Smithing table"], stonecutting: ["Cortador de pedras", "Stonecutter"], cooking_pot: ["Panela de cozinhar", "Cooking pot"], cooking_pot_shapeless: ["Panela de cozinhar", "Cooking pot"] };
export function recipeWhere(type: string) {
  const k = String(type || "").split(":").pop()!;
  return RECIPE_TYPE[k] ? RECIPE_TYPE[k][EN ? 1 : 0] : prettyId(k);
}
/** Arbustos naturais de uma fruta (spawnConditions). */
export function berryGrove(ctx: Ctx, b: Any): ReactNode[] {
  const out: ReactNode[] = [];
  for (const s of b?.spawn || []) {
    const v = String(s.variant || "").split(":").pop();
    const size = s.minGroveSize ? <> <small className="muted">· {tr("grupos de", "groves of")} {s.minGroveSize === s.maxGroveSize ? s.minGroveSize : `${s.minGroveSize}–${s.maxGroveSize}`}</small></> : null;
    if (v === "all_biome") out.push(<>{tr("Arbustos naturais em ", "Wild bushes in ")}<b>{tr("qualquer bioma", "any biome")}</b>{size}</>);
    else if (v === "preferred_biome") out.push(<>{tr("Arbustos naturais nos biomas preferidos", "Wild bushes in preferred biomes")}: {(b.biomes || []).length ? join(b.biomes.map((x: string) => <BiomeLink ctx={ctx} raw={"#" + x} />)) : "—"}{size}</>);
    else if (v === "specific_biome") out.push(<>{tr("Arbustos naturais só em", "Wild bushes only in")} <BiomeLink ctx={ctx} raw={s.biome?.startsWith("#") || s.biome?.includes("is_") ? "#" + s.biome.replace(/^#/, "") : s.biome} />{size}</>);
  }
  return out;
}

// ---------------------------------------------------------------- receita desenhada como no jogo
const STATION: Record<string, [string, [string, string]]> = {
  shaped: ["table", ["Bancada de trabalho", "Crafting table"]], shapeless: ["table", ["Bancada de trabalho", "Crafting table"]],
  smelting: ["furnace", ["Fornalha", "Furnace"]], blasting: ["furnace", ["Alto-forno", "Blast furnace"]], smoking: ["furnace", ["Defumador", "Smoker"]], campfire_cooking: ["furnace", ["Fogueira", "Campfire"]],
  smithing_transform: ["smith", ["Mesa de ferraria", "Smithing table"]], stonecutting: ["cutter", ["Cortador de pedras", "Stonecutter"]],
};
function Slot({ ctx, r, rep, big = false, n }: { ctx: Ctx; r?: string | null; rep?: Any; big?: boolean; n?: number }) {
  const cls = `slot${big ? " big" : ""}`;
  if (!r) return <span className={cls} />;
  const isTag = r.startsWith("#");
  const show = isTag ? rep?.[r] : r;
  const key = show ? String(show).replace(/^cobblemon:/, "") : null;
  const it = key ? ctx.items?.[key] : null;
  const name = isTag ? `${tr("Qualquer item de", "Any item from")}: ${prettyId(r)}` : it ? loc(it) : prettyId(r);
  const inner = <>{key ? <ItemImg k={key} it={it} /> : <i className="ii ii-none" />}{isTag && <span className="tag-mark">#</span>}{n && n > 1 ? <span className="cnt">{n}</span> : null}</>;
  return it && !isTag ? <Link className={cls} to={`/item/${key}`} data-tip={name}>{inner}</Link> : <span className={cls} data-tip={name}>{inner}</span>;
}
/** Desenha a receita na "interface" da estação (bancada, fornalha, ferraria…). */
export function CraftGui({ ctx, r, resultKey }: { ctx: Ctx; r: Any; resultKey: string }) {
  if (!r) return null;
  const t0 = String(r.type || "").split(":").pop()!;
  const [kind, label] = STATION[t0] || (/cooking_pot/.test(t0) ? ["table", ["Panela de cozinhar", "Cooking pot"]] : ["table", [prettyId(t0), prettyId(t0)]]);
  const res = <Slot ctx={ctx} r={resultKey} big n={r.n} />;
  const arrow = <span className="gui-arrow" />;
  let body: ReactNode;
  if (kind === "furnace") body = <div className="gui-furnace"><div className="col"><Slot ctx={ctx} r={(r.ing || r.grid?.filter(Boolean) || [])[0]} rep={r.rep} /><span className="gui-flame" /><span className="slot fuel" data-tip={tr("Combustível", "Fuel")}><ItemImg k="minecraft:coal" /></span></div>{arrow}{res}</div>;
  else if (kind === "smith") body = <div className="gui-row">{(r.smith || []).map((x: string, i: number) => <Slot key={i} ctx={ctx} r={x} rep={r.rep} />)}{arrow}{res}</div>;
  else if (kind === "cutter") body = <div className="gui-row"><Slot ctx={ctx} r={(r.ing || [])[0]} rep={r.rep} />{arrow}{res}</div>;
  else {
    const cells: (string | null)[] = r.grid || [...(r.ing || []), ...Array(9).fill(null)].slice(0, 9);
    body = <div className="gui-row"><div className="gui-grid">{cells.map((x, i) => <Slot key={i} ctx={ctx} r={x} rep={r.rep} />)}</div>{arrow}{res}</div>;
  }
  const note = t0 === "shapeless" || /cooking_pot_shapeless/.test(t0) ? tr("Sem formato fixo: os itens podem ficar em qualquer posição.", "Shapeless: items can go in any slot.")
    : kind === "table" && r.grid ? tr("Coloque os itens exatamente nesta posição.", "Place the items exactly in this layout.") : "";
  return <><div className="mc-gui"><div className="gui-title">{label[EN ? 1 : 0]}</div>{body}</div>{note && <p className="gui-note">{note}</p>}</>;
}
