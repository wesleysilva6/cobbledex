import { getMoves, getLearners, dexById } from "../data.js";
import { esc, monImg, typeChip, typesPlain, TYPES, typeName, catChip, CAT_KEYS, catName, norm, qs, setQs, debounce, sortableTable, pageHead, field, searchInput, switchEl, crumbs, emptyBox } from "../ui.js";
import { t, tr, loc, EN } from "../i18n.js";
import { ic } from "../icons.js";

const TARGET = {
  normal: ["Um alvo adjacente", "One adjacent target"], self: ["O próprio usuário", "The user"], allAdjacentFoes: ["Todos os oponentes adjacentes", "All adjacent foes"],
  allAdjacent: ["Todos os adjacentes", "All adjacent"], any: ["Qualquer alvo", "Any target"], adjacentAlly: ["Um aliado adjacente", "One adjacent ally"],
  adjacentAllyOrSelf: ["Usuário ou aliado", "User or ally"], adjacentFoe: ["Um oponente adjacente", "One adjacent foe"], allies: ["Aliados", "Allies"],
  allySide: ["Lado aliado", "Ally side"], foeSide: ["Lado oponente", "Foe side"], all: ["Campo inteiro", "Whole field"], randomNormal: ["Oponente aleatório", "Random foe"],
  scripted: ["Variável", "Varies"], allyTeam: ["Equipe aliada", "Ally team"],
};
const other = (o) => (EN ? (o.name !== o.en ? o.name : "") : o.en !== o.name ? o.en : "");

export default async function moves(el) {
  const all = await getMoves();
  const p = qs();
  const state = { q: p.get("q") || "", type: p.get("type") || "", cat: p.get("cat") || "", all: p.get("all") === "1" };
  el.innerHTML = `
    ${pageHead(t("n_moves"), "", tr("Batalha", "Battle"), `<div class="count" id="count"></div>`)}
    <div class="filter-panel">
      <div class="filters">
        ${field(t("search"), searchInput("f-q", state.q, t("name_pt_en")))}
        ${field(t("type"), `<select class="input" id="f-type"><option value="">${t("all")}</option>${TYPES.map((tp) => `<option value="${tp}" data-color="var(--t-${tp})">${typeName(tp)}</option>`).join("")}</select>`)}
        ${field(t("category"), `<select class="input" id="f-cat"><option value="">${t("all_f")}</option>${CAT_KEYS.map((k) => `<option value="${k}">${catName(k)}</option>`).join("")}</select>`)}
      </div>
      <div class="row">${switchEl("f-all", t("show_unused_moves"), state.all)}</div>
    </div>
    <div class="table-wrap"><table><thead><tr>
      <th data-sort="nm">${t("move")}</th><th data-sort="type">${t("type")}</th><th data-sort="cat">${t("category")}</th>
      <th class="num" data-sort="pow" data-desc="1">${t("power")}</th><th class="num" data-sort="accN" data-desc="1">${t("accuracy")}</th><th class="num" data-sort="pp" data-desc="1">PP</th>
      <th class="num" data-sort="n" data-desc="1">${t("learners")}</th><th>${t("description")}</th>
    </tr></thead><tbody></tbody></table></div>`;
  const $ = (s) => el.querySelector(s);
  $("#f-type").value = state.type; $("#f-cat").value = state.cat;
  const rows = Object.entries(all).map(([id, m]) => ({ id, ...m, nm: loc(m), accN: typeof m.acc === "number" ? m.acc : 101, s: norm(m.name + " " + m.en) }));
  const render = (m) => `<tr><td><a href="#/move/${m.id}"><b>${esc(m.nm)}</b></a>${other(m) ? `<br><small class="muted">${esc(other(m))}</small>` : ""}</td><td>${m.type ? typeChip(m.type) : ""}</td><td>${catChip(m.cat)}</td>
    <td class="num">${m.pow ?? "—"}</td><td class="num">${m.acc === true ? "∞" : m.acc ?? "—"}</td><td class="num">${m.pp ?? "—"}</td><td class="num">${m.n}</td><td><small class="muted">${esc(loc(m, "desc"))}</small></td></tr>`;
  const filtered = () => {
    const n = norm(state.q);
    return rows.filter((m) => (state.all || m.n > 0) && (!n || m.s.includes(n)) && (!state.type || m.type === state.type) && (!state.cat || m.cat === state.cat));
  };
  const tb = sortableTable(el, filtered(), render, { key: "nm" });
  const apply = () => {
    const f = filtered();
    $("#count").innerHTML = `<b>${f.length}</b> ${t("moves_n")}`;
    tb.redraw(f);
    setQs({ q: state.q, type: state.type, cat: state.cat, all: state.all ? 1 : "" });
  };
  $("#f-q").addEventListener("input", debounce((e) => { state.q = e.target.value; apply(); }, 120));
  $("#f-type").addEventListener("change", (e) => { state.type = e.target.value; apply(); });
  $("#f-cat").addEventListener("change", (e) => { state.cat = e.target.value; apply(); });
  $("#f-all").addEventListener("change", (e) => { state.all = e.target.checked; apply(); });
  apply();
}

const HOW = { tm: ["TM", "TM"], egg: ["Ovo", "Egg"], tutor: ["Tutor", "Tutor"], legacy: ["Legado", "Legacy"], special: ["Especial", "Special"], evolution: ["Ao evoluir", "On evolution"], form_change: ["Troca de forma", "Form change"] };
const howText = (h) => h.split(",").map((x) => (x.startsWith("lv") ? `${t("lv")} ${x.slice(2)}` : HOW[x] ? HOW[x][EN ? 1 : 0] : x)).join(", ");

export async function detail(el, id) {
  const [all, learners, dex] = await Promise.all([getMoves(), getLearners(), dexById()]);
  const m = all[id];
  if (!m) throw new Error(tr("Golpe não encontrado.", "Move not found."));
  const list = (learners[id] || []).filter(([sid]) => dex[sid]).sort((a, b) => dex[a[0]].num - dex[b[0]].num);
  const stat = (k, v) => `<div class="fact"><div class="k">${k}</div><div class="v" style="font:700 1.4rem var(--mono)">${v}</div></div>`;
  el.innerHTML = `
    ${crumbs([[t("n_moves"), "#/moves"], [loc(m)]])}
    <header class="page-head"><div>
      <div class="eyebrow">${t("k_move")}</div>
      <h1>${esc(loc(m))} ${other(m) ? `<small class="muted" style="font-size:.5em">${esc(other(m))}</small>` : ""}</h1>
      <div class="row" style="margin-top:10px">${m.type ? typeChip(m.type) : ""} ${catChip(m.cat)} ${m.contact ? `<span class="chip">${t("contact")}</span>` : ""} ${m.past ? `<span class="chip warn">${esc(m.past)}</span>` : ""}</div>
    </div></header>
    <div class="grid cols-2">
      <div class="card">
        <div class="facts">${stat(t("power"), m.pow ?? "—")}${stat(t("accuracy"), m.acc === true ? "∞" : m.acc ?? "—")}${stat("PP", m.pp ?? "—")}${stat(t("priority"), m.pri ? (m.pri > 0 ? "+" : "") + m.pri : "0")}</div>
        <p class="muted" style="margin:14px 0 0">${t("target")}: <b style="color:var(--text)">${esc(TARGET[m.target]?.[EN ? 1 : 0] || m.target || "—")}</b></p>
      </div>
      <div class="card"><div class="card-title">${ic("info")}<h3>${t("description")}</h3></div><p style="margin:0">${esc(loc(m, "desc") || t("no_desc"))}</p></div>
    </div>
    <section class="section">
      <div class="card-title"><h2>${t("who_learns")}</h2><span class="spacer"></span><span class="count"><b>${list.length}</b> Pokémon</span></div>
      ${list.length ? `<div class="table-wrap"><table><thead><tr><th>Pokémon</th><th>${t("types")}</th><th>${t("how")}</th></tr></thead><tbody>
        ${list.map(([sid, how]) => `<tr><td><a class="mon-cell" href="#/pokemon/${sid}">${monImg(dex[sid])}${esc(dex[sid].name)}</a></td><td>${typesPlain(dex[sid].types)}</td><td>${esc(howText(how))}</td></tr>`).join("")}
      </tbody></table></div>` : emptyBox(t("nobody_learns"), "sword")}
    </section>`;
}
