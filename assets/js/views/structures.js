import { getStructures, getItems, getBiomes, getSpawns, dexById, structById } from "../data.js";
import { esc, monImg, itemImg, typesPlain, prettyId, norm, qs, setQs, debounce, pageHead, field, searchInput, switchEl, emptyBox, crumbs, copyText, bucket } from "../ui.js";
import { biomeName, itemName, itemChip, spawnCard, craftGui } from "../format.js";
import { t, tr, loc, EN, num } from "../i18n.js";
import { ic } from "../icons.js";

export const CATS = {
  gym: [["Ginásios", "Gyms"], "gym"],
  legendary: [["Lendários e míticos", "Legendaries & mythicals"], "crown"],
  habitat: [["Habitats", "Habitats"], "tree"],
  ruins: [["Ruínas", "Ruins"], "ruins"],
  mega: [["Mega Evolução", "Mega Evolution"], "mega"],
  village: [["Vilas", "Villages"], "village"],
  ocean: [["Oceano", "Ocean"], "wave"],
  fossil: [["Fósseis", "Fossils"], "bone"],
  other: [["Outras", "Other"], "castle"],
};
const catName = (c) => (CATS[c] || CATS.other)[0][EN ? 1 : 0];
const catIcon = (c) => (CATS[c] || CATS.other)[1];
const DIMS = { overworld: "overworld", nether: "nether", end: "end" };

/** 1 (comum) a 5 (muito rara), pela distância média entre estruturas e a frequência. */
function rarity(s) {
  if (!s.spacing) return 0;
  const eff = s.spacing / Math.sqrt(s.frequency || 1);
  return eff <= 16 ? 1 : eff <= 32 ? 2 : eff <= 64 ? 3 : eff <= 128 ? 4 : 5;
}
const rarityDots = (r) => (r ? `<span class="rarity" title="${r}/5">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= r ? "on" : ""}"></i>`).join("")}</span>` : "");
const nsLabel = (ns) => ({ minecraft: "Minecraft", cobbleverse: "COBBLEVERSE", cobblemon: "Cobblemon", lumymon: "LumyMon", mega_showdown: "Mega Showdown", legendarymonuments: "Legendary Monuments" }[ns] || prettyId(ns));

export default async function structures(el) {
  const [all, dex, itemsAll] = await Promise.all([getStructures(), dexById(), getItems()]);
  const p = qs();
  const state = { q: p.get("q") || "", cat: p.get("cat") || "", dim: p.get("dim") || "", ns: p.get("ns") || "", loc: p.get("loc") === "1", mon: p.get("mon") === "1", alt: p.get("alt") === "1" };
  const nss = [...new Set(all.map((s) => s.ns))].sort();
  const counts = Object.fromEntries(Object.keys(CATS).map((c) => [c, all.filter((s) => (s.cat || "other") === c).length]));

  el.innerHTML = `
    ${pageHead(t("n_structures"), t("st_lead"), tr("Mundo", "World"), `<div class="count" id="count"></div>`)}
    <div class="cat-tiles" id="cats">
      <button data-c="" class="c-all">${ic("globe")}<span>${t("all_f")}</span><b>${all.length}</b></button>
      ${Object.keys(CATS).filter((c) => counts[c]).map((c) => `<button data-c="${c}" class="c-${c}">${ic(catIcon(c))}<span>${catName(c)}</span><b>${counts[c]}</b></button>`).join("")}
    </div>
    <div class="filter-panel">
      <div class="filters">
        ${field(t("search"), searchInput("f-q", state.q, tr("Torre, ginásio, Pokémon…", "Tower, gym, Pokémon…")))}
        ${field(t("dimension"), `<select class="input" id="f-dim"><option value="">${t("all_f")}</option>${Object.keys(DIMS).map((d) => `<option value="${d}">${t(d)}</option>`).join("")}</select>`)}
        ${field(t("source"), `<select class="input" id="f-ns"><option value="">${t("all_f")}</option>${nss.map((n) => `<option value="${esc(n)}">${esc(nsLabel(n))}</option>`).join("")}</select>`)}
      </div>
      <div class="row">${switchEl("f-loc", t("with_locator"), state.loc)} ${switchEl("f-mon", t("with_pokemon"), state.mon)} ${switchEl("f-alt", tr("Com altar de invocação", "With summoning altar"), state.alt)}<span class="spacer"></span><a class="btn ghost sm" href="#/structures">${ic("x")} ${t("clear")}</a></div>
    </div>
    <div id="out"></div>`;
  const $ = (s) => el.querySelector(s);
  $("#f-dim").value = state.dim; $("#f-ns").value = state.ns;

  const card = (s) => {
    const items = (s.locators || []).filter((l) => l.kind === "item");
    const r = rarity(s);
    const mons = (s.pokemon || []).map((id) => dex[id]).filter(Boolean);
    const sum = (s.summons || []).filter((m) => dex[m.p]);
    return `<a class="st-card c-${s.cat || "other"}" href="#/structure/${encodeURIComponent(s.id)}">
      ${ic(catIcon(s.cat), "st-ico")}
      <div class="row" style="gap:6px"><span class="chip">${ic(catIcon(s.cat))} ${catName(s.cat)}</span>${s.dim && s.dim !== "overworld" ? `<span class="chip red">${t(s.dim)}</span>` : ""}</div>
      <h3>${esc(loc(s))}</h3>
      <div class="row" style="gap:8px;font-size:.8rem" class="muted"><span class="muted mono">${esc(nsLabel(s.ns))}</span>${r ? `<span class="spacer"></span>${rarityDots(r)}` : ""}</div>
      ${sum.length ? `<div class="st-summon">${sum.slice(0, 3).map((m) => `<span class="ss">${monImg(dex[m.p], "", dex[m.p].name)}<span><b>${esc(dex[m.p].name)}</b><small>${m.items.length ? m.items.map((k) => itemImg(k, itemsAll[k.replace(/^cobblemon:/, "")])).join("") : ic("sparkles")}</small></span></span>`).join("")}<span class="st-summon-tag">${ic("sparkles")} ${tr("Altar", "Altar")}</span></div>` : ""}
      ${mons.length ? `<div class="mons">${mons.slice(0, 8).map((d) => monImg(d, "", d.name)).join("")}${mons.length > 8 ? `<small class="muted" style="align-self:center;margin-left:10px">+${mons.length - 8}</small>` : ""}</div>` : ""}
      ${items.length ? `<div class="chips">${items.slice(0, 3).map((l) => `<span class="chip warn">${ic("radar")} ${esc(loc(l))}</span>`).join("")}</div>`
        : (s.locators || []).length ? `<div class="chips"><span class="chip green">${ic("scroll")} ${t("cartographer")}</span></div>` : ""}
    </a>`;
  };

  const apply = () => {
    const n = norm(state.q);
    const list = all.filter((s) => {
      if (state.cat && (s.cat || "other") !== state.cat) return false;
      if (state.dim && (s.dim || "overworld") !== state.dim) return false;
      if (state.ns && s.ns !== state.ns) return false;
      if (state.loc && !(s.locators || []).length) return false;
      if (state.mon && !(s.pokemon || []).length) return false;
      if (state.alt && !(s.summons || []).length) return false;
      if (n) {
        const hay = norm([s.name, s.en, s.id, ...(s.pokemon || []).map((id) => dex[id]?.name || id), ...(s.locators || []).map((l) => (l.name || "") + " " + (l.en || "")), ...(s.summons || []).map((m) => (dex[m.p]?.name || m.p) + " " + m.items.join(" "))].join(" "));
        if (!hay.includes(n)) return false;
      }
      return true;
    }).sort((a, b) => (b.summons?.length ? 1 : 0) - (a.summons?.length ? 1 : 0) || (b.locators?.length ? 1 : 0) - (a.locators?.length ? 1 : 0) || (b.pokemon?.length || 0) - (a.pokemon?.length || 0) || loc(a).localeCompare(loc(b)));
    setQs({ q: state.q, cat: state.cat, dim: state.dim, ns: state.ns, loc: state.loc ? 1 : "", mon: state.mon ? 1 : "", alt: state.alt ? 1 : "" });
    el.querySelectorAll("#cats button").forEach((b) => b.classList.toggle("on", b.dataset.c === state.cat));
    $("#count").innerHTML = `<b>${list.length}</b> ${t("structures_n")}`;
    $("#out").innerHTML = list.length ? `<div class="st-grid">${list.map(card).join("")}</div>` : emptyBox(t("no_st"), "castle");
  };
  el.querySelectorAll("#cats button").forEach((b) => b.addEventListener("click", () => { state.cat = b.dataset.c; apply(); }));
  $("#f-q").addEventListener("input", debounce((e) => { state.q = e.target.value; apply(); }, 120));
  for (const k of ["dim", "ns", "loc", "mon", "alt"]) $(`#f-${k}`).addEventListener("change", (e) => { state[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value; apply(); });
  apply();
}

// ---------------------------------------------------------------- detalhe
function recipeHtml(ctx, recipe, item) {
  if (!recipe) return "";
  return `<details class="recipe-drop" open><summary>${ic("grid")} ${t("recipe")}</summary>${craftGui(ctx, recipe, item)}</details>`;
}

/** Card "Invocação": Pokémon do altar + itens necessários. Exportado para a página do Pokémon. */
export function summonCard(ctx, s, { only, title = true } = {}) {
  const list = (s.summons || []).filter((m) => ctx.dex[m.p] && (!only || m.p === only));
  if (!list.length) return "";
  const body = list.map((m) => {
    const d = ctx.dex[m.p];
    return `<div class="summon" style="--tc:var(--t-${d.types[0]})">
      <a class="summon-mon" href="#/pokemon/${d.id}">${monImg(d, "", d.name)}<b>${esc(d.name)}</b><span class="types">${typesPlain(d.types)}</span></a>
      <div class="summon-body">
        <div class="summon-steps">
          ${m.items.length ? `<div class="step"><span class="n">1</span><div><small>${tr("Itens necessários", "Required items")}</small><div class="chips">${m.items.map((k) => itemChip(ctx, k, "chip item big")).join("")}</div></div></div>` : ""}
          <div class="step"><span class="n">${m.items.length ? 2 : 1}</span><div><small>${tr("Onde usar", "Where to use")}</small><div>${ic("sparkles")} ${esc(EN ? m.blockEn || m.blockName || prettyId(m.block) : m.blockName || prettyId(m.block))}${m.anchor ? ` <span class="muted">· ${tr("precisa do bloco Summon Anchor embaixo", "needs a Summon Anchor block below")}</span>` : ""}</div></div></div>
          ${m.lv ? `<div class="step"><span class="n">${ic("chart")}</span><div><small>${tr("Nível ao aparecer", "Level when summoned")}</small><div><b>${t("lv")} ${esc(m.lv)}</b></div></div></div>` : ""}
        </div>
        <p class="summon-how">${esc((EN ? m.noteEn : m.note) || tr("Clique com o botão direito no altar segurando o item para invocar o Pokémon.", "Right-click the altar while holding the item to summon the Pokémon."))}</p>
      </div>
    </div>`;
  }).join("");
  return title ? `<div class="card summon-card" style="grid-column:1/-1">
    <div class="card-title">${ic("sparkles")}<h2>${tr("Invocação no altar", "Altar summoning")}</h2><span class="spacer"></span><span class="chip violet">${tr("não nasce sozinho", "doesn't spawn naturally")}</span></div>
    <p class="muted" style="margin:-4px 0 14px">${tr("Nesta estrutura o Pokémon não nasce sozinho: você invoca ele no altar com os itens abaixo.", "Here the Pokémon doesn't spawn on its own: you summon it at the altar with the items below.")}</p>
    <div class="summons">${body}</div></div>` : `<div class="summons">${body}</div>`;
}

export async function detail(el, id) {
  const [byId, items, biomes, spawns, dex] = await Promise.all([structById(), getItems(), getBiomes(), getSpawns(), dexById()]);
  const s = byId[id];
  if (!s) throw new Error(tr("Estrutura não encontrada.", "Structure not found."));
  const ctx = { items, biomes, dex, structures: byId };
  const r = rarity(s);
  const rules = spawns.filter((x) => (x.str || []).some((st) => st.replace(/^#/, "") === s.id) && dex[x.p]);
  const monIds = [...new Set([...(s.pokemon || []), ...rules.map((x) => x.p)])].filter((m) => dex[m]);
  const cmd = `/locate structure ${s.id}`;

  const locs = (s.locators || []).map((l) => {
    if (l.kind === "item") {
      return `<div class="locator"><div class="ico">${ic("radar")}</div><div>
        <h4>${itemName(ctx, l.item)} <span class="chip warn" style="margin-left:6px">${t("locator_item")}</span></h4>
        ${loc(l, "desc") ? `<p style="margin:0 0 6px">${esc(loc(l, "desc"))}</p>` : ""}
        <p class="muted" style="margin:0;font-size:.88rem">${t("locator_item_how")}</p>
        ${recipeHtml(ctx, l.recipe, l.item)}
      </div></div>`;
    }
    if (l.kind === "trade") {
      return `<div class="locator map"><div class="ico">${ic("scroll")}</div><div>
        <h4>${t("cartographer")}</h4>
        <p style="margin:0 0 6px">${t("cartographer_how", { v: `<b>${esc(prettyId(l.source))}</b>` })}</p>
        ${l.cost?.length ? `<div class="chips"><span class="sub muted" style="font-size:.78rem">${t("pays")}:</span> ${l.cost.map((c) => itemChip(ctx, c)).join(" ")}</div>` : ""}
      </div></div>`;
    }
    if (l.kind === "loot") {
      return `<div class="locator map"><div class="ico">${ic("chest")}</div><div>
        <h4>${t("chest_map")}</h4><p style="margin:0">${t("chest_map_how", { s: `<span class="mono">${esc(l.source)}</span>` })}</p>
      </div></div>`;
    }
    return "";
  }).join("");

  const biomeChips = (s.biomes || []).slice(0, 60).map((b) => {
    const raw = b.includes(":") ? b : `minecraft:${b}`;
    return `<a class="chip" href="#/spawns?biome=${encodeURIComponent(raw)}">${esc(biomeName(ctx, raw))}</a>`;
  }).join(" ");

  el.innerHTML = `
    ${crumbs([[t("n_structures"), "#/structures"], [catName(s.cat), `#/structures?cat=${s.cat || "other"}`], [loc(s)]])}
    <header class="page-head"><div>
      <div class="eyebrow">${ic(catIcon(s.cat))} ${catName(s.cat)}</div>
      <h1>${esc(loc(s))}</h1>
      <div class="row" style="margin-top:10px">
        <span class="chip">${ic("globe")} ${t(s.dim || "overworld")}</span>
        <span class="chip">${esc(nsLabel(s.ns))}</span>
        ${r ? `<span class="chip">${t("rarity_lbl")} ${rarityDots(r)}</span>` : ""}
        ${monIds.length ? `<span class="chip green">${monIds.length} Pokémon</span>` : ""}
        ${(s.summons || []).length ? `<span class="chip violet">${ic("sparkles")} ${tr("Altar de invocação", "Summoning altar")}</span>` : ""}
      </div>
    </div></header>

    <div class="grid cols-2">
      <div class="card" style="grid-column:1/-1">
        <div class="card-title">${ic("compass", "compass")}<h2>${t("how_locate")}</h2></div>
        <div class="grid cols-2">
          ${locs}
          <div class="locator cmd"><div class="ico">${ic("terminal")}</div><div>
            <h4>${t("cmd")}</h4><p class="muted" style="margin:0 0 8px;font-size:.88rem">${t("cmd_how")}</p>
            <div class="cmdline"><code>${esc(cmd)}</code><button class="btn sm" id="copyCmd">${ic("copy")} ${t("copy")}</button></div>
          </div></div>
        </div>
      </div>

      ${summonCard(ctx, s)}

      ${monIds.length ? `<div class="card" style="grid-column:1/-1">
        <div class="card-title">${ic("dex")}<h2>${t("spawns_here")}</h2><span class="spacer"></span><span class="count"><b>${monIds.length}</b></span></div>
        <div class="spawn-list">${monIds.map((m) => spawnCard(ctx, dex[m], rules.filter((x) => x.p === m), { max: 2, empty: t("only_spawn_rule") })).join("")}</div>
      </div>` : ""}

      <div class="card">
        <div class="card-title">${ic("map")}<h2>${t("where_gen")}</h2></div>
        ${biomeChips ? `<div class="chips">${biomeChips}</div>${(s.biomes || []).length > 60 ? `<p class="muted">+${s.biomes.length - 60}</p>` : ""}` : `<p class="muted">${t("st_none_biome")}</p>`}
        ${s.biomeTag ? `<p class="muted mono" style="margin:12px 0 0;font-size:.8rem">#${esc(s.biomeTag)}</p>` : ""}
      </div>

      <div class="card">
        <div class="card-title">${ic("info")}<h2>${t("tech")}</h2></div>
        <dl class="kv">
          <dt>${t("st_id")}</dt><dd class="mono">${esc(s.id)}</dd>
          ${s.spacing ? `<dt>${t("spacing")}</dt><dd>~${num(s.spacing)} ${t("chunks")} <small class="muted">(${num(s.spacing * 16)} ${t("blocks")})</small></dd>` : ""}
          ${s.separation ? `<dt>${tr("Separação mínima", "Minimum separation")}</dt><dd>${num(s.separation)} ${t("chunks")}</dd>` : ""}
          ${s.frequency != null && s.frequency < 1 ? `<dt>${t("frequency")}</dt><dd>${num(s.frequency * 100)}%</dd>` : ""}
          ${s.type ? `<dt>${t("st_type")}</dt><dd>${esc(prettyId(s.type))}</dd>` : ""}
          ${s.layer ? `<dt>${t("st_ns")}</dt><dd><small>${esc(s.layer.replace(/^(mod|datapack|resourcepack):/, ""))}</small></dd>` : ""}
        </dl>
      </div>
    </div>`;
  el.querySelector("#copyCmd").addEventListener("click", () => copyText(cmd));
}
