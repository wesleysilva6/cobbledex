import { getAbilities, dexById } from "../data.js";
import { esc, monImg, typesPlain, norm, qs, setQs, debounce, sortableTable, pageHead, field, searchInput, crumbs, emptyBox } from "../ui.js";
import { t, tr, loc, EN } from "../i18n.js";
import { ic } from "../icons.js";

const other = (o) => (EN ? (o.name !== o.en ? o.name : "") : o.en !== o.name ? o.en : "");

export default async function abilities(el) {
  const all = await getAbilities();
  const state = { q: qs().get("q") || "" };
  el.innerHTML = `
    ${pageHead(t("n_abilities"), "", tr("Batalha", "Battle"), `<div class="count" id="count"></div>`)}
    <div class="filter-panel"><div class="filters" style="margin:0">${field(t("search"), searchInput("f-q", state.q, t("name_or_effect")))}</div></div>
    <div class="table-wrap"><table><thead><tr><th data-sort="nm">${t("k_ability")}</th><th>${t("effect")}</th><th class="num" data-sort="n" data-desc="1">Pokémon</th></tr></thead><tbody></tbody></table></div>`;
  const rows = Object.entries(all).filter(([, a]) => a.holders).map(([id, a]) => ({ id, ...a, nm: loc(a), n: a.holders.length, s: norm(a.name + " " + a.en + " " + loc(a, "desc")) }));
  const render = (a) => `<tr><td><a href="#/ability/${a.id}"><b>${esc(a.nm)}</b></a>${other(a) ? `<br><small class="muted">${esc(other(a))}</small>` : ""}</td><td><small class="muted">${esc(loc(a, "desc"))}</small></td><td class="num">${a.n}</td></tr>`;
  const filtered = () => rows.filter((a) => !state.q || a.s.includes(norm(state.q)));
  const tb = sortableTable(el, filtered(), render, { key: "nm" });
  const apply = () => { const f = filtered(); el.querySelector("#count").innerHTML = `<b>${f.length}</b>`; tb.redraw(f); setQs({ q: state.q }); };
  el.querySelector("#f-q").addEventListener("input", debounce((e) => { state.q = e.target.value; apply(); }, 120));
  apply();
}

export async function detail(el, id) {
  const [all, dex] = await Promise.all([getAbilities(), dexById()]);
  const a = all[id];
  if (!a) throw new Error(tr("Habilidade não encontrada.", "Ability not found."));
  const holders = (a.holders || []).filter(([sid]) => dex[sid]).sort((x, y) => dex[x[0]].num - dex[y[0]].num);
  el.innerHTML = `
    ${crumbs([[t("n_abilities"), "#/abilities"], [loc(a)]])}
    <header class="page-head"><div><div class="eyebrow">${t("k_ability")}</div><h1>${esc(loc(a))} ${other(a) ? `<small class="muted" style="font-size:.5em">${esc(other(a))}</small>` : ""}</h1></div></header>
    <div class="card"><div class="card-title">${ic("spark")}<h3>${t("effect")}</h3></div><p style="margin:0">${esc(loc(a, "desc") || t("no_desc"))}</p></div>
    <section class="section">
      <div class="card-title"><h2>${t("with_ability")}</h2><span class="spacer"></span><span class="count"><b>${holders.length}</b></span></div>
      ${holders.length ? `<div class="table-wrap"><table><thead><tr><th>Pokémon</th><th>${t("types")}</th><th>${t("ability_kind")}</th></tr></thead><tbody>
        ${holders.map(([sid, h]) => `<tr><td><a class="mon-cell" href="#/pokemon/${sid}">${monImg(dex[sid])}${esc(dex[sid].name)}</a></td><td>${typesPlain(dex[sid].types)}</td><td>${h ? `<span class="chip violet">${t("hidden_cap")}</span>` : t("normal")}</td></tr>`).join("")}
      </tbody></table></div>` : emptyBox(t("nobody_ability"), "spark")}
    </section>`;
}
