import { getMisc, getDex } from "../data.js";
import { typeChip, TYPES, typeName, qs, setQs, pageHead } from "../ui.js";
import { effectiveness, multClass, multLabel } from "../format.js";
import { t, tr } from "../i18n.js";
import { ic } from "../icons.js";

export default async function types(el) {
  const [misc, dex] = await Promise.all([getMisc(), getDex()]);
  let sel = (qs().get("t") || "").split(",").filter((x) => TYPES.includes(x)).slice(0, 2);
  const atkMult = (a, d) => effectiveness(misc.typechart, [d])[a];

  const chart = `<div class="table-wrap"><table style="font-size:.78rem;text-align:center">
    <thead><tr><th style="text-align:left">${t("atk_def")}</th>${TYPES.map((d) => `<th title="${typeName(d)}" style="padding:8px 2px;text-align:center"><span class="type" style="--tc:var(--t-${d});padding:2px 5px;font-size:.58rem">${typeName(d).slice(0, 3)}</span></th>`).join("")}</tr></thead>
    <tbody>${TYPES.map((a) => `<tr><td style="text-align:left">${typeChip(a, false)}</td>${TYPES.map((d) => { const m = atkMult(a, d); return `<td class="${multClass(m)}" style="padding:7px 2px;text-align:center;font-weight:700">${m === 1 ? "" : multLabel(m)}</td>`; }).join("")}</tr>`).join("")}</tbody>
  </table></div>`;

  const draw = () => {
    setQs({ t: sel.join(",") });
    const calc = el.querySelector("#calc");
    el.querySelectorAll("[data-type]").forEach((b) => { const on = sel.includes(b.dataset.type); b.style.opacity = on || !sel.length ? 1 : 0.35; b.style.transform = on ? "translateY(-2px) scale(1.06)" : ""; });
    if (!sel.length) { calc.innerHTML = `<p class="muted">${t("pick_1_2")}</p>`; return; }
    const eff = effectiveness(misc.typechart, sel);
    const offense = sel.map((a) => ({ a, strong: TYPES.filter((d) => atkMult(a, d) === 2), weak: TYPES.filter((d) => atkMult(a, d) === 0.5), none: TYPES.filter((d) => atkMult(a, d) === 0) }));
    const groups = [[4, "4×"], [2, "2×"], [0.5, "½×"], [0.25, "¼×"], [0, `0× (${tr("imune", "immune")})`]];
    const mons = dex.filter((d) => d.impl && d.types.length === sel.length && sel.every((x) => d.types.includes(x)));
    calc.innerHTML = `<div class="grid cols-2">
      <div class="card"><div class="card-title">${ic("shield")}<h2>${t("defending")} · ${sel.map(typeName).join(" / ")}</h2></div>
        ${groups.map(([m, l]) => { const ts = TYPES.filter((x) => eff[x] === m); return ts.length ? `<div class="row" style="margin:10px 0"><b class="${multClass(m)} mono" style="min-width:90px">${l}</b> ${ts.map((x) => typeChip(x)).join(" ")}</div>` : ""; }).join("")}
      </div>
      <div class="card"><div class="card-title">${ic("sword")}<h2>${t("attacking")}</h2></div>
        ${offense.map((o) => `<h3 style="margin-top:12px">${t("moves_of", { t: typeName(o.a) })}</h3>
          ${o.strong.length ? `<div class="row" style="margin:8px 0"><b class="x2" style="min-width:150px">${t("super_eff")}</b> ${o.strong.map((x) => typeChip(x)).join(" ")}</div>` : ""}
          ${o.weak.length ? `<div class="row" style="margin:8px 0"><b class="x05" style="min-width:150px">${t("not_eff")}</b> ${o.weak.map((x) => typeChip(x)).join(" ")}</div>` : ""}
          ${o.none.length ? `<div class="row" style="margin:8px 0"><b class="x0" style="min-width:150px">${t("no_eff")}</b> ${o.none.map((x) => typeChip(x)).join(" ")}</div>` : ""}`).join("")}
      </div>
    </div>
    <p style="margin-top:14px"><a class="btn primary" href="#/pokedex?type=${sel[0]}${sel[1] ? "&type2=" + sel[1] : "&type2=none"}">${t("see_n_mon", { n: mons.length })} ${ic("arrow")}</a></p>`;
  };

  el.innerHTML = `
    ${pageHead(t("n_types"), t("pick_types"), tr("Batalha", "Battle"))}
    <div class="chips" style="margin-bottom:18px">${TYPES.map((x) => `<button class="type" data-type="${x}" style="--tc:var(--t-${x});border:0;cursor:pointer;font-size:.82rem;padding:7px 14px 7px 11px">${typeName(x)}</button>`).join("")}</div>
    <div id="calc"></div>
    <section class="section"><div class="card-title">${ic("grid")}<h2>${t("full_chart")}</h2></div><p class="muted">${t("chart_hint")}</p>${chart}</section>`;
  el.querySelectorAll("[data-type]").forEach((b) => b.addEventListener("click", () => {
    const x = b.dataset.type;
    sel = sel.includes(x) ? sel.filter((y) => y !== x) : [...sel, x].slice(-2);
    draw();
  }));
  draw();
}
