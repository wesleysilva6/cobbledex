import { getItems, dexById, getStructures, getBiomes, load } from "../data.js";
import { esc, monImg, itemImg, norm, qs, setQs, debounce, prettyId, pageHead, field, searchInput, switchEl, crumbs, emptyBox, paged } from "../ui.js";
import { itemChip, itemName, lootRows, recipeWhere, berryGrove, structureLink, craftGui } from "../format.js";
import { t, tr, loc, EN } from "../i18n.js";
import { ic } from "../icons.js";

const CATS = [
  ["summon", ["Invocam lendários (altares)", "Summon legendaries (altars)"], (i) => i.summon],
  ["evo", ["Usado em evolução", "Used in evolution"], (i) => i.evo],
  ["drop", ["Dropado por Pokémon", "Dropped by Pokémon"], (i) => i.drop],
  ["loot", ["Encontrado em baús", "Found in chests"], (i) => i.loot],
  ["craft", ["Tem receita", "Craftable"], (i) => i.recipe],
  ["locator", ["Localizadores de estruturas", "Structure locators"], (i, id, loc) => loc.has(id)],
  ["berry", ["Frutas", "Berries"], (i, id) => id.endsWith("_berry")],
  ["ball", ["Poké Bolas", "Poké Balls"], (i, id) => id.endsWith("_ball")],
  ["fossil", ["Fósseis", "Fossils"], (i, id) => id.includes("fossil")],
  ["held", ["Itens de batalha", "Battle items"], (i) => i.sd],
  ["mega", ["Pedras de Mega Evolução", "Mega Stones"], (i, id) => /^(mega_showdown|zamega):.+ite(_?[xyz])?$/.test(id)],
  ["addon", ["Itens de addons do modpack", "Modpack addon items"], (i) => i.mod],
];
const other = (o) => (EN ? (o.en && o.name !== o.en ? o.name : "") : o.en && o.en !== o.name ? o.en : "");

/** item id → estruturas que ele localiza */
async function locatorMap() {
  const st = await getStructures().catch(() => []);
  const m = new Map();
  for (const s of st) for (const l of s.locators || []) if (l.kind === "item") { if (!m.has(l.item)) m.set(l.item, []); m.get(l.item).push(s); }
  return m;
}

export default async function items(el) {
  const [all, locs] = await Promise.all([getItems(), locatorMap()]);
  const p = qs();
  const state = { q: p.get("q") || "", cat: p.get("cat") || "", mc: p.get("mc") === "1" };
  el.innerHTML = `
    ${pageHead(t("n_items"), "", tr("Itens e mundo", "Items & world"), `<div class="count" id="count"></div>`)}
    <div class="filter-panel">
      <div class="filters">
        ${field(t("search"), searchInput("f-q", state.q, t("item_ph")))}
        ${field(t("category"), `<select class="input" id="f-cat"><option value="">${t("all_f")}</option>${CATS.map(([k, n]) => `<option value="${k}">${n[EN ? 1 : 0]}</option>`).join("")}</select>`)}
      </div>
      <div class="row">${switchEl("f-mc", t("incl_mc"), state.mc)}</div>
    </div>
    <div class="item-list" id="out"></div>`;
  const $ = (s) => el.querySelector(s);
  $("#f-cat").value = state.cat;
  const rows = Object.entries(all).map(([id, i]) => ({ id, ...i, nm: loc(i), s: norm(i.name + " " + (i.en || "") + " " + id) })).sort((a, b) => a.nm.localeCompare(b.nm));
  let cleanup;
  const row = (i) => {
    const tags = [
      i.summon ? `<span class="chip violet">${ic("sparkles")} ${tr("invoca", "summons")} ${i.summon.length > 1 ? `(${i.summon.length})` : ""}</span>` : "",
      locs.has(i.id) ? `<span class="chip warn">${ic("radar")} ${t("locates")}</span>` : "",
      i.evo ? `<span class="chip green">${tr("evolução", "evolution")}</span>` : "",
      i.recipe ? `<span class="chip">${ic("grid")} ${tr("receita", "recipe")}</span>` : "",
      i.loot ? `<span class="chip">${ic("chest")} ${tr("baús", "chests")}</span>` : "",
      i.drop ? `<span class="chip">${ic("dex")} drop</span>` : "",
    ].join("");
    return `<a class="item-row" href="#/item/${esc(i.id)}">
      <span class="item-ico">${itemImg(i.id, i)}</span>
      <span class="item-main"><b>${esc(i.nm)}</b>${other(i) ? ` <small class="muted">${esc(other(i))}</small>` : ""}<small class="desc">${esc(loc(i, "desc") || "")}</small></span>
      <span class="item-tags">${i.mod ? `<span class="chip mono">${esc(i.mod)}</span>` : ""}${tags}</span>
    </a>`;
  };
  const apply = () => {
    const n = norm(state.q);
    const catFn = CATS.find(([k]) => k === state.cat)?.[2];
    const f = rows.filter((i) => (state.mc || !i.mc) && (!n || i.s.includes(n)) && (!catFn || catFn(i, i.id, locs)));
    $("#count").innerHTML = `<b>${f.length}</b> ${tr("itens", "items")}`;
    cleanup?.();
    $("#out").innerHTML = f.length ? "" : emptyBox(t("no_more_info"), "bag");
    if (f.length) cleanup = paged($("#out"), f, row, 80);
    setQs({ q: state.q, cat: state.cat, mc: state.mc ? 1 : "" });
  };
  $("#f-q").addEventListener("input", debounce((e) => { state.q = e.target.value; apply(); }, 120));
  $("#f-cat").addEventListener("change", (e) => { state.cat = e.target.value; apply(); });
  $("#f-mc").addEventListener("change", (e) => { state.mc = e.target.checked; apply(); });
  apply();
}

const section = (icon, title, body, count) => `<section class="card find-sec"><div class="card-title">${ic(icon)}<h2>${title}</h2>${count ? `<span class="spacer"></span><span class="count"><b>${count}</b></span>` : ""}</div>${body}</section>`;
const srcList = (rows) => `<ul class="src-list">${rows.map(([icon, html]) => `<li>${ic(icon)}<span>${html}</span></li>`).join("")}</ul>`;

export async function detail(el, id) {
  const [all, dex, locs, structures, biomes, berries] = await Promise.all([getItems(), dexById(), locatorMap(), getStructures(), getBiomes(), load("berries").catch(() => [])]);
  const i = all[id];
  if (!i) throw new Error(tr("Item não encontrado.", "Item not found."));
  const stMap = Object.fromEntries(structures.map((s) => [s.id, s]));
  const ctx = { items: all, dex, structures: stMap, biomes };
  const mon = (sid) => (dex[sid] ? `<a class="mon-cell" href="#/pokemon/${sid}">${monImg(dex[sid])}${esc(dex[sid].name)}</a>` : esc(prettyId(sid)));
  const evo = (i.evo || []).filter(([a]) => dex[a]);
  const drop = (i.drop || []).filter(([a]) => dex[a]).sort((a, b) => (b[1] ?? 100) - (a[1] ?? 100));
  const st = locs.get(id) || [];
  const berry = berries.find((b) => b.id === id);
  const grove = berry ? berryGrove(ctx, berry) : [];
  const loot = lootRows(ctx, i.loot);
  const summons = (i.summon || []).filter(([p]) => dex[p]);

  // ---- onde encontrar
  const where = [];
  for (const g of grove) where.push(["leaf", g]);
  for (const [a, b] of i.mut || []) where.push(["dna", `${tr("Mutação: plante", "Mutation: plant")} ${itemName(ctx, a)} ${tr("ao lado de", "next to")} ${itemName(ctx, b)}`]);
  if (i.recipe) where.push(["grid", `${tr("Fabricação", "Crafting")} · ${esc(recipeWhere(i.recipe.type))}`]);
  if (drop.length) where.push(["dex", tr(`Drop de ${drop.length} Pokémon (veja abaixo)`, `Dropped by ${drop.length} Pokémon (see below)`)]);
  for (const r of loot) where.push(r);
  if (berry && !grove.length && !(i.mut || []).length) where.push(["info", tr("Não nasce em arbustos naturais: consiga em baús, drops ou trocas.", "Doesn't grow in wild bushes: get it from chests, drops or trades.")]);

  el.innerHTML = `
    ${crumbs([[t("n_items"), "#/items"], [loc(i)]])}
    <header class="page-head item-head"><div class="item-hero">${itemImg(id, i, "xl")}</div><div>
      <div class="eyebrow">${i.mod ? esc(i.mod) : "Item"}</div>
      <h1>${esc(loc(i))} ${other(i) ? `<small class="muted" style="font-size:.5em">${esc(other(i))}</small>` : ""}</h1>
      ${loc(i, "desc") ? `<p class="lead">${esc(loc(i, "desc"))}</p>` : ""}
      <div class="row" style="margin-top:10px;gap:6px">
        ${summons.length ? `<span class="chip violet">${ic("sparkles")} ${tr("Item de invocação", "Summoning item")}</span>` : ""}
        ${st.length ? `<span class="chip warn">${ic("radar")} ${t("locates")}</span>` : ""}
        <span class="chip mono">${esc(id.includes(":") ? id : "cobblemon:" + id)}</span>
      </div>
    </div></header>

    <div class="grid cols-2">
      ${summons.length ? `<section class="card summon-card" style="grid-column:1/-1"><div class="card-title">${ic("sparkles")}<h2>${tr("Usado para invocar", "Used to summon")}</h2></div>
        <div class="summon-mini">${summons.map(([p, sid]) => {
          const s = stMap[sid]; const m = s?.summons?.find((x) => x.p === p);
          const d = dex[p];
          return `<div class="sm" style="--tc:var(--t-${d.types[0]})"><a href="#/pokemon/${p}">${monImg(d, "", d.name)}</a><div>
            <a href="#/pokemon/${p}"><b>${esc(d.name)}</b></a>${m?.lv ? ` <small class="muted">${t("lv")} ${esc(m.lv)}</small>` : ""}
            <div class="muted" style="font-size:.85rem">${ic("sparkles")} ${esc(m?.blockName ? (EN ? m.blockEn || m.blockName : m.blockName) : tr("Altar", "Altar"))}</div>
            ${s ? `<div style="margin-top:6px">${structureLink(ctx, sid)}</div>` : ""}
            ${m && m.items.length > 1 ? `<div class="chips" style="margin-top:6px"><small class="muted">${tr("junto com", "together with")}</small> ${m.items.filter((k) => k !== id).map((k) => itemChip(ctx, k)).join("")}</div>` : ""}
          </div></div>`;
        }).join("")}</div></section>` : ""}

      ${section("pin", tr("Onde encontrar", "Where to find"), where.length ? srcList(where) : `<p class="muted">${tr("Nenhuma fonte encontrada nos dados do modpack (pode vir de trocas, lojas ou comandos).", "No source found in the modpack data (may come from trades, shops or commands).")}</p>`)}

      ${i.recipe ? section("grid", tr("Receita", "Recipe"), craftGui(ctx, i.recipe, id)) : ""}

      ${berry ? section("berry", tr("Plantio", "Farming"), `<dl class="kv">
          <dt>${t("yield")}</dt><dd>${berry.yield ? `${berry.yield.min}–${berry.yield.max}` : "—"}</dd>
          <dt>${t("growth")}</dt><dd>${berry.growth ? `${berry.growth.min}–${berry.growth.max} min` : "—"}</dd>
          <dt>${t("mulch")}</dt><dd>${(berry.mulch || []).map(prettyId).join(", ") || "—"}</dd>
        </dl><a class="btn ghost sm" href="#/berries" style="margin-top:10px">${t("n_berries")} ${ic("arrow")}</a>`) : ""}

      ${st.length ? `<section class="card" style="grid-column:1/-1"><div class="card-title">${ic("compass", "compass")}<h2>${t("locates")}</h2></div><div class="st-grid">${st.map((s) => `<a class="st-card c-${s.cat || "other"}" href="#/structure/${encodeURIComponent(s.id)}">${ic("castle", "st-ico")}<h3>${esc(loc(s))}</h3><small class="muted mono">${esc(s.id)}</small>${s.pokemon?.length ? `<div class="mons">${s.pokemon.map((p) => dex[p]).filter(Boolean).slice(0, 8).map((d) => monImg(d)).join("")}</div>` : ""}</a>`).join("")}</div></section>` : ""}

      ${evo.length ? `<section class="card" style="grid-column:1/-1"><div class="card-title">${ic("dna")}<h2>${t("used_evolve")}</h2></div><div class="table-wrap"><table><thead><tr><th>${t("from")}</th><th>${t("to")}</th><th>${t("how")}</th></tr></thead><tbody>
        ${evo.map(([a, b, how]) => `<tr><td>${mon(a)}</td><td>${mon(b)}</td><td>${how === "use" ? t("use_item") : t("hold_item")}</td></tr>`).join("")}</tbody></table></div></section>` : ""}

      ${drop.length ? `<section class="card" style="grid-column:1/-1"><div class="card-title">${ic("dex")}<h2>${t("who_drops")}</h2><span class="spacer"></span><span class="count"><b>${drop.length}</b></span></div><div class="drop-grid">
        ${drop.map(([a, pct, q]) => `<a class="drop" href="#/pokemon/${a}">${monImg(dex[a])}<span><b>${esc(dex[a].name)}</b><small class="muted">${[pct != null ? pct + "%" : "", q ? `${esc(q)}×` : ""].filter(Boolean).join(" · ")}</small></span></a>`).join("")}</div></section>` : ""}
    </div>`;
}
