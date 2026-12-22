import { getDex, getAbilities } from "../data.js";
import { esc, monImg, typesPlain, types, dexNum, TYPES, typeName, labelName, bucketName, BUCKET_KEYS, STAT_SHORT, norm, qs, setQs, debounce, paged, pageHead, field, searchInput, switchEl, emptyBox, syncSelect } from "../ui.js";
import { t, loc, EN } from "../i18n.js";
import { ic } from "../icons.js";

const tot = (p) => (p.st || []).reduce((a, b) => a + b, 0);
const SORTS = () => ({
  num: [t("dex_num"), (a, b) => a.num - b.num],
  name: [t("name"), (a, b) => a.name.localeCompare(b.name)],
  total: [t("total_stats"), (a, b) => tot(b) - tot(a)],
  ...Object.fromEntries(STAT_SHORT.map((n, i) => [`s${i}`, [n, (a, b) => (b.st?.[i] || 0) - (a.st?.[i] || 0)]])),
});

export default async function pokedex(el) {
  const [dex, abilities] = await Promise.all([getDex(), getAbilities()]);
  const sorts = SORTS();
  const p = qs();
  const labels = [...new Set(dex.flatMap((d) => d.labels || []))].filter(labelName).sort((a, b) => labelName(a).localeCompare(labelName(b)));
  const abList = Object.entries(abilities).filter(([, a]) => a.holders).map(([id, a]) => [id, loc(a)]).sort((a, b) => a[1].localeCompare(b[1]));
  const state = {
    q: p.get("q") || "", type: p.get("type") || "", type2: p.get("type2") || "", gen: p.get("gen") || "",
    label: p.get("label") || "", rare: p.get("rare") || "", ab: p.get("ab") || "",
    all: p.get("all") === "1", spawn: p.get("spawn") === "1", sort: p.get("sort") || "num", mode: p.get("mode") || "grid",
  };
  const typeOpts = TYPES.map((tp) => `<option value="${tp}" data-color="var(--t-${tp})">${typeName(tp)}</option>`).join("");

  el.innerHTML = `
    ${pageHead(t("n_dex"), "", "Cobblemon", `<div class="count" id="count"></div>`)}
    <div class="filter-panel">
      <div class="filters">
        ${field(t("nm_or_num"), searchInput("f-q", state.q, "Pikachu, 25…"))}
        ${field(t("type"), `<select class="input" id="f-type"><option value="">${t("all")}</option>${typeOpts}</select>`)}
        ${field(t("type2"), `<select class="input" id="f-type2"><option value="">${t("any")}</option><option value="none">${t("single_type")}</option>${typeOpts}</select>`)}
        ${field(t("gen"), `<select class="input" id="f-gen"><option value="">${t("all_f")}</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => `<option value="${g}">${t("gen_n")} ${g}</option>`).join("")}</select>`)}
        ${field(t("category"), `<select class="input" id="f-label"><option value="">${t("all_f")}</option>${labels.map((l) => `<option value="${l}">${labelName(l)}</option>`).join("")}</select>`)}
        ${field(t("spawn_rarity"), `<select class="input" id="f-rare"><option value="">${t("any")}</option>${BUCKET_KEYS.filter((k) => k !== "boss").map((k) => `<option value="${k}">${bucketName(k)}</option>`).join("")}</select>`)}
        ${field(t("ability"), `<select class="input" id="f-ab"><option value="">${t("any")}</option>${abList.map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join("")}</select>`)}
        ${field(t("sort_by"), `<select class="input" id="f-sort">${Object.entries(sorts).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join("")}</select>`)}
      </div>
      <div class="row">
        ${switchEl("f-all", t("show_unimpl"), state.all)}
        ${switchEl("f-spawn", t("only_spawning"), state.spawn)}
        <span class="spacer"></span>
        <div class="seg" id="f-mode"><button data-v="grid">${ic("grid")} ${t("cards")}</button><button data-v="table">${ic("list")} ${t("table")}</button></div>
        <a class="btn ghost sm" href="#/pokedex">${ic("x")} ${t("clear")}</a>
      </div>
    </div>
    <div id="out"></div>`;

  const $ = (id) => el.querySelector(id);
  for (const k of ["type", "type2", "gen", "label", "rare", "ab", "sort"]) $(`#f-${k}`).value = state[k];

  let cleanup = () => {};
  const apply = () => {
    const n = norm(state.q.trim());
    const num = /^#?\d+$/.test(n) ? parseInt(n.replace("#", "")) : null;
    const list = dex.filter((d) => {
      if (!state.all && !d.impl) return false;
      if (state.spawn && !d.sp) return false;
      if (num != null ? d.num !== num : n && !norm(d.name + " " + d.id).includes(n)) return false;
      if (state.type && !d.types.includes(state.type)) return false;
      if (state.type2 === "none" && d.types.length > 1) return false;
      if (state.type2 && state.type2 !== "none" && !d.types.includes(state.type2)) return false;
      if (state.gen && d.gen !== +state.gen) return false;
      if (state.label && !(d.labels || []).includes(state.label)) return false;
      if (state.rare && !(d.rare || []).includes(state.rare)) return false;
      if (state.ab && !(d.ab || []).includes(state.ab)) return false;
      return true;
    });
    list.sort(sorts[state.sort]?.[1] || sorts.num[1]);
    setQs({ q: state.q, type: state.type, type2: state.type2, gen: state.gen, label: state.label, rare: state.rare, ab: state.ab, all: state.all ? 1 : "", spawn: state.spawn ? 1 : "", sort: state.sort !== "num" ? state.sort : "", mode: state.mode !== "grid" ? state.mode : "" });
    el.querySelectorAll("#f-mode button").forEach((b) => b.classList.toggle("on", b.dataset.v === state.mode));
    $("#count").innerHTML = `<b>${list.length}</b> Pokémon`;
    cleanup();
    const out = $("#out");
    if (!list.length) { out.innerHTML = emptyBox(t("no_mon")); cleanup = () => {}; return; }
    if (state.mode === "table") {
      out.innerHTML = `<div class="table-wrap"><table><thead><tr><th class="num">#</th><th>Pokémon</th><th>${t("types")}</th>${STAT_SHORT.map((s) => `<th class="num">${s}</th>`).join("")}<th class="num">${t("total")}</th></tr></thead><tbody></tbody></table></div>`;
      cleanup = paged(out.querySelector("tbody"), list, (d) => `<tr><td class="num">${d.num}</td><td><a class="mon-cell" href="#/pokemon/${d.id}">${monImg(d)}${esc(d.name)}</a></td><td>${types(d.types)}</td>${(d.st || []).map((v) => `<td class="num">${v}</td>`).join("")}<td class="num"><b>${tot(d)}</b></td></tr>`, 150);
    } else {
      out.innerHTML = `<div class="dex"></div>`;
      cleanup = paged(out.firstChild, list, (d) => `
        <a class="mon${d.impl ? "" : " off"}" href="#/pokemon/${d.id}" style="--tc:var(--t-${d.types[0]})" ${d.impl ? "" : `title="${esc(t("not_impl"))}"`}>
          <span class="num">${dexNum(d.num)}</span>${d.impl ? "" : `<span class="flag">${ic("warn")}</span>`}
          ${monImg(d, "", d.name)}<span class="name">${esc(d.name)}</span><span class="types">${typesPlain(d.types)}</span>
          ${state.sort === "total" || state.sort.startsWith("s") ? `<span class="bst">${state.sort === "total" ? tot(d) : d.st?.[+state.sort.slice(1)]}</span>` : ""}
        </a>`, 120);
    }
  };

  const bind = (k) => $(`#f-${k}`).addEventListener("change", (e) => { state[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value; apply(); });
  ["type", "type2", "gen", "label", "rare", "ab", "sort", "all", "spawn"].forEach(bind);
  $("#f-q").addEventListener("input", debounce((e) => { state.q = e.target.value; apply(); }, 120));
  el.querySelectorAll("#f-mode button").forEach((b) => b.addEventListener("click", () => { state.mode = b.dataset.v; apply(); }));
  apply();
}
