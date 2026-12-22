import { getDex, getMisc } from "../data.js";
import { esc, monImg, typesPlain, typeChip, statName, STAT_KEYS, TYPES, qs, setQs, pageHead, emptyBox } from "../ui.js";
import { effectiveness, multClass, multLabel } from "../format.js";
import { t, tr } from "../i18n.js";
import { ic } from "../icons.js";

const COLORS = ["#ff5a4e", "#3fd0b2", "#5aa3ff", "#f7c548"];

export default async function compare(el) {
  const [dex, misc] = await Promise.all([getDex(), getMisc()]);
  const byId = Object.fromEntries(dex.map((d) => [d.id, d]));
  let ids = (qs().get("p") || "").split(",").filter((id) => byId[id]).slice(0, 4);
  const opts = dex.filter((d) => d.impl).sort((a, b) => a.name.localeCompare(b.name));

  el.innerHTML = `
    ${pageHead(t("n_compare"), t("compare_lead"), tr("Batalha", "Battle"))}
    <div class="filter-panel"><div class="filters" style="margin:0;grid-template-columns:minmax(220px,360px)">
      <label>${tr("Adicionar Pokémon", "Add Pokémon")}<select class="input" id="add"><option value="">— ${tr("escolha", "choose")} —</option>${opts.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select></label>
    </div></div>
    <div id="out"></div>`;

  const draw = () => {
    setQs({ p: ids.join(",") });
    const out = el.querySelector("#out");
    if (!ids.length) { out.innerHTML = emptyBox(`${t("compare_empty")} <a href="#/compare?p=garchomp,dragonite,tyranitar">Garchomp × Dragonite × Tyranitar</a>`, "scale"); return; }
    const mons = ids.map((id) => byId[id]);
    const max = Math.max(...mons.flatMap((m) => m.st || [0]), 150);
    const effs = mons.map((m) => effectiveness(misc.typechart, m.types));
    out.innerHTML = `
      <div class="grid" style="grid-template-columns:repeat(${mons.length},minmax(150px,1fr))">
        ${mons.map((m, i) => `<div class="mon" style="--tc:var(--t-${m.types[0]});border-top:3px solid ${COLORS[i]}">
          <a href="#/pokemon/${m.id}">${monImg(m, "", m.name)}</a><a class="name" href="#/pokemon/${m.id}">${esc(m.name)}</a><span class="types">${typesPlain(m.types)}</span>
          <button class="btn sm ghost" data-rm="${m.id}" style="margin-top:6px">${ic("x")} ${t("remove")}</button></div>`).join("")}
      </div>
      <div class="card section"><div class="card-title">${ic("chart")}<h2>${t("base_stats")}</h2></div>
        ${STAT_KEYS.map((k, si) => `<div style="margin:12px 0"><div class="row" style="justify-content:space-between;margin-bottom:4px"><b>${statName(k)}</b><span class="mono">${mons.map((m, i) => `<span style="color:${COLORS[i]}">${m.st?.[si] ?? "—"}</span>`).join(" · ")}</span></div>
          ${mons.map((m, i) => `<div class="stat" style="grid-template-columns:1fr;margin:3px 0"><div class="bar"><i style="--w:${((m.st?.[si] || 0) / max) * 100}%;--sc:${COLORS[i]}"></i></div></div>`).join("")}</div>`).join("")}
        <div class="row" style="justify-content:space-between;border-top:1px dashed var(--line-2);padding-top:10px"><b>${t("total")}</b><span class="mono">${mons.map((m, i) => `<span style="color:${COLORS[i]}">${(m.st || []).reduce((a, b) => a + b, 0)}</span>`).join(" · ")}</span></div>
      </div>
      <div class="section"><div class="card-title">${ic("shield")}<h2>${t("dmg_taken")}</h2></div><div class="table-wrap"><table><thead><tr><th>${t("move_type")}</th>${mons.map((m, i) => `<th class="num" style="color:${COLORS[i]}">${esc(m.name)}</th>`).join("")}</tr></thead><tbody>
        ${TYPES.map((x) => `<tr><td>${typeChip(x)}</td>${effs.map((e) => `<td class="num ${multClass(e[x])}">${e[x] === 1 ? "1×" : multLabel(e[x])}</td>`).join("")}</tr>`).join("")}
      </tbody></table></div></div>`;
    out.querySelectorAll("[data-rm]").forEach((b) => b.addEventListener("click", () => { ids = ids.filter((x) => x !== b.dataset.rm); draw(); }));
  };
  el.querySelector("#add").addEventListener("change", (e) => {
    const id = e.target.value;
    if (id && !ids.includes(id)) { ids = [...ids, id].slice(-4); draw(); }
  });
  draw();
}
