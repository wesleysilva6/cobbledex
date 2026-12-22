import { getMisc, getDex, getMoves, getAbilities } from "../data.js";
import { esc, monImg, TYPES, typeName, typeIcon, typeBadge, qs, setQs, pageHead } from "../ui.js";
import { effectiveness, multClass, multLabel } from "../format.js";
import { t, tr, loc, EN } from "../i18n.js";
import { ic } from "../icons.js";

const mini = (x, link = true) => link
  ? `<button class="tmini" data-pick="${x}" style="--tc:var(--t-${x})">${typeIcon(x)}${esc(typeName(x))}</button>`
  : `<span class="tmini" style="--tc:var(--t-${x})">${typeIcon(x)}${esc(typeName(x))}</span>`;
const minis = (arr, empty = "—") => (arr.length ? arr.map((x) => mini(x)).join("") : `<span class="muted">${empty}</span>`);

// habilidades que mudam o dano recebido de um tipo
const ABIL = {
  levitate: [["ground", 0]], eartheater: [["ground", 0]],
  flashfire: [["fire", 0]], wellbakedbody: [["fire", 0]],
  waterabsorb: [["water", 0]], stormdrain: [["water", 0]], dryskin: [["water", 0], ["fire", 1.25]],
  voltabsorb: [["electric", 0]], lightningrod: [["electric", 0]], motordrive: [["electric", 0]],
  sapsipper: [["grass", 0]],
  thickfat: [["fire", 0.5], ["ice", 0.5]], heatproof: [["fire", 0.5]], waterbubble: [["fire", 0.5]], purifyingsalt: [["ghost", 0.5]],
  fluffy: [["fire", 2]],
  wonderguard: [["*", 0]],
};
const CAT = { Physical: ["Físico", "Physical", "sword"], Special: ["Especial", "Special", "spark"], Status: ["Status", "Status", "info"] };

export default async function types(el) {
  const [misc, dex, moves, abilities] = await Promise.all([getMisc(), getDex(), getMoves(), getAbilities()]);
  let sel = (qs().get("t") || "").split(",").filter((x) => TYPES.includes(x)).slice(0, 2);

  const cache = {};
  const defOf = (d) => (cache[d] ||= effectiveness(misc.typechart, [d]));
  const atk = (a, d) => defOf(d)[a] ?? 1;
  const strongVs = (a) => TYPES.filter((d) => atk(a, d) === 2);
  const weakVs = (a) => TYPES.filter((d) => atk(a, d) === 0.5);
  const noVs = (a) => TYPES.filter((d) => atk(a, d) === 0);
  const takes = (d, m) => TYPES.filter((a) => atk(a, d) === m);
  const impl = dex.filter((d) => d.impl);
  const monCount = Object.fromEntries(TYPES.map((x) => [x, impl.filter((d) => d.types.includes(x)).length]));
  const moveList = Object.entries(moves).filter(([, m]) => m.n > 0).map(([id, m]) => ({ id, ...m }));
  const moveCount = Object.fromEntries(TYPES.map((x) => [x, moveList.filter((m) => m.type === x).length]));

  // ---------------------------------------------------------------- tabela completa
  const chart = `<div class="tc-legend">
      <span><i class="x2"></i> 2× ${tr("supereficaz", "super effective")}</span><span><i class="x05"></i> ½× ${tr("pouco eficaz", "not very effective")}</span><span><i class="x0"></i> 0× ${tr("sem efeito", "no effect")}</span>
    </div>
    <div class="tc-wrap"><table class="tc" id="tc">
    <thead><tr><th class="corner"><span>${tr("Defesa", "Defense")} →</span><span>${tr("Ataque", "Attack")} ↓</span></th>${TYPES.map((d, j) => `<th class="ch" data-c="${j}"><button data-pick="${d}" title="${esc(typeName(d))}" style="--tc:var(--t-${d})">${typeIcon(d)}</button></th>`).join("")}</tr></thead>
    <tbody>${TYPES.map((a, i) => `<tr data-r="${i}"><th class="rh"><button data-pick="${a}" style="--tc:var(--t-${a})">${typeIcon(a)}<span>${esc(typeName(a))}</span></button></th>${TYPES.map((d, j) => {
      const m = atk(a, d);
      return `<td data-c="${j}" class="${multClass(m)}" title="${esc(typeName(a))} → ${esc(typeName(d))}: ${multLabel(m)}">${m === 1 ? "" : multLabel(m).replace("×", "")}</td>`;
    }).join("")}</tr>`).join("")}</tbody>
  </table></div>`;

  // ---------------------------------------------------------------- resumo de todos os tipos
  const cheat = () => `<div class="tcards">${TYPES.map((x) => `<article class="tcard" style="--tc:var(--t-${x})">
      <button class="tcard-head" data-pick="${x}">${typeIcon(x, "ticon big")}<span class="nm">${esc(typeName(x))}<small>${monCount[x]} Pokémon · ${moveCount[x]} ${tr("golpes", "moves")}</small></span>${ic("arrow")}</button>
      <div class="tcard-body">
        <div class="tline good"><small>${ic("sword")} ${tr("Forte contra", "Strong against")}</small><div>${minis(strongVs(x))}</div></div>
        <div class="tline bad"><small>${ic("shield")} ${tr("Fraco contra", "Weak to")}</small><div>${minis(takes(x, 2))}</div></div>
        <div class="tline"><small>${tr("Resiste", "Resists")}</small><div>${minis(takes(x, 0.5))}</div></div>
        ${takes(x, 0).length ? `<div class="tline imm"><small>${tr("Imune a", "Immune to")}</small><div>${minis(takes(x, 0))}</div></div>` : ""}
      </div>
    </article>`).join("")}</div>`;

  // ---------------------------------------------------------------- análise do(s) tipo(s) escolhido(s)
  const analysis = () => {
    const eff = effectiveness(misc.typechart, sel);
    const m = (x) => eff[x] ?? 1;
    const lanes = (sel.length === 2 ? [4, 2, 1, 0.5, 0.25, 0] : [2, 1, 0.5, 0]).map((mult) => ({ mult, ts: TYPES.filter((x) => m(x) === mult) }));
    const weak = TYPES.filter((x) => m(x) > 1).sort((a, b) => m(b) - m(a)), res = TYPES.filter((x) => m(x) < 1 && m(x) > 0), imm = TYPES.filter((x) => m(x) === 0);
    const cover = TYPES.map((d) => ({ d, best: Math.max(...sel.map((a) => atk(a, d))) }));
    const superHit = cover.filter((c) => c.best === 2);
    const mons = impl.filter((d) => d.types.length === sel.length && sel.every((x) => d.types.includes(x))).sort((a, b) => a.num - b.num);
    const label = sel.map(typeName).join(" / ");
    const laneName = { 4: tr("Muito fraco", "Very weak"), 2: tr("Fraco", "Weak"), 1: tr("Normal", "Neutral"), 0.5: tr("Resiste", "Resists"), 0.25: tr("Resiste muito", "Strongly resists"), 0: tr("Imune", "Immune") };

    // habilidades destes Pokémon que mudam o confronto
    const abil = Object.entries(ABIL).map(([id, fx]) => {
      const who = mons.filter((d) => (d.ab || []).includes(id));
      if (!who.length) return null;
      const txt = fx.map(([tp, mult]) => tp === "*" ? tr("só recebe dano de golpes supereficazes", "only takes damage from super effective moves")
        : `${mini(tp)} <b class="${multClass(mult) || ""}">${mult === 1.25 ? "1,25×" : multLabel(mult)}</b> <small class="muted">(${tr("era", "was")} ${multLabel(m(tp))})</small>`).join(" · ");
      return `<div class="abil-row"><a class="abil-name" href="#/ability/${id}">${esc(loc(abilities[id]) || id)}</a><div class="abil-fx">${txt}</div>
        <div class="abil-mons">${who.slice(0, 8).map((d) => `<a href="#/pokemon/${d.id}" title="${esc(d.name)}">${monImg(d, "", d.name)}</a>`).join("")}${who.length > 8 ? `<small class="muted">+${who.length - 8}</small>` : ""}</div></div>`;
    }).filter(Boolean);

    const topMoves = (tp) => moveList.filter((mv) => mv.type === tp && mv.pow > 0).sort((a, b) => b.pow - a.pow || (b.acc || 100) - (a.acc || 100)).slice(0, 6);

    return `
    <section class="t-hero" style="--t1:var(--t-${sel[0]});--t2:var(--t-${sel[1] || sel[0]})">
      <div class="t-hero-icons">${sel.map((x) => typeBadge(x, "xl")).join("")}</div>
      <div class="t-hero-main">
        <div class="t-hero-name">${sel.map((x) => `<span class="type big" style="--tc:var(--t-${x})">${typeIcon(x)}${esc(typeName(x))}</span>`).join("")}</div>
        <div class="t-tip">
          ${weak.length ? `<div><small>${ic("sword")} ${tr("Para vencer, use golpes de", "To beat it, use moves of")}</small><div>${weak.map((x) => `${mini(x)}${m(x) === 4 ? `<b class="x4 tip-x">4×</b>` : ""}`).join("")}</div></div>` : ""}
          ${res.length || imm.length ? `<div><small>${ic("shield")} ${tr("Evite golpes de", "Avoid moves of")}</small><div>${[...imm, ...res].map((x) => mini(x)).join("")}</div></div>` : ""}
        </div>
      </div>
      <div class="t-stats">
        <div class="bad"><b>${weak.length}</b><span>${tr("fraquezas", "weaknesses")}</span></div>
        <div class="good"><b>${res.length}</b><span>${tr("resistências", "resistances")}</span></div>
        <div class="imm"><b>${imm.length}</b><span>${tr("imunidades", "immunities")}</span></div>
        <div class="atk"><b>${superHit.length}</b><span>${tr("tipos que acerta forte", "types hit hard")}</span></div>
      </div>
    </section>

    <div class="t-grid">
      <section class="card">
        <div class="card-title">${ic("shield")}<h2>${tr("Recebendo dano", "Taking damage")}</h2><span class="spacer"></span><small class="muted">${tr("golpes de cada tipo contra", "moves of each type against")} ${esc(label)}</small></div>
        <div class="lanes">${lanes.map((l) => `<div class="lane ${multClass(l.mult) || "x1"}${l.ts.length ? "" : " lane-none"}">
            <div class="lane-head"><b>${multLabel(l.mult)}</b><span>${laneName[l.mult]}</span></div>
            <div class="lane-body">${l.ts.length ? l.ts.map((x) => mini(x)).join("") : "—"}</div>
          </div>`).join("")}</div>
        ${abil.length ? `<div class="abil-box"><h3>${ic("spark")} ${tr("Habilidades que mudam isso", "Abilities that change this")}</h3>${abil.join("")}</div>` : ""}
      </section>

      <section class="card">
        <div class="card-title">${ic("sword")}<h2>${tr("Atacando", "Attacking")}</h2></div>
        ${sel.map((a) => `<div class="atk-block">
          <h3>${typeBadge(a)}<span>${tr("Golpes de", "Moves of")} <b>${esc(typeName(a))}</b></span></h3>
          <div class="atk-row good"><small>2× ${tr("supereficaz", "super effective")}</small><div>${minis(strongVs(a))}</div></div>
          <div class="atk-row bad"><small>½× ${tr("pouco eficaz", "not very effective")}</small><div>${minis(weakVs(a))}</div></div>
          ${noVs(a).length ? `<div class="atk-row none"><small>0× ${tr("sem efeito", "no effect")}</small><div>${minis(noVs(a))}</div></div>` : ""}
        </div>`).join("")}
        ${sel.length === 2 ? `<div class="coverage">
          <h3>${tr("Cobertura juntando os dois tipos", "Combined coverage")} <small class="muted">${tr("(melhor golpe contra cada tipo)", "(best move against each type)")}</small></h3>
          <div class="cov-strip">${cover.map((c) => `<button class="cov ${multClass(c.best) || "x1"}" data-pick="${c.d}" style="--tc:var(--t-${c.d})" title="${esc(typeName(c.d))}: ${multLabel(c.best)}">${typeIcon(c.d)}<b>${multLabel(c.best)}</b></button>`).join("")}</div>
          <p class="muted" style="margin:10px 0 0;font-size:.86rem">${superHit.length === TYPES.length ? tr("Acerta todos os tipos de forma supereficaz.", "Hits every type super effectively.")
            : `${tr("Nenhum dos dois acerta forte", "Neither hits hard")}: ${minis(cover.filter((c) => c.best < 2).map((c) => c.d))}`}</p>
        </div>` : ""}
      </section>
    </div>

    <section class="card t-moves">
      <div class="card-title">${ic("star")}<h2>${tr("Golpes mais fortes", "Strongest moves")}</h2></div>
      <div class="t-moves-grid">${sel.map((tp) => `<div><h3>${typeBadge(tp)} ${esc(typeName(tp))}</h3><ol class="mv-rank">${topMoves(tp).map((mv) => {
        const c = CAT[mv.cat] || CAT.Status;
        return `<li><a href="#/move/${esc(mv.id)}"><span class="mv-n">${esc(loc(mv))}</span><span class="mv-cat" title="${c[EN ? 1 : 0]}">${ic(c[2])}${c[EN ? 1 : 0]}</span><b class="mv-pow">${mv.pow}</b><span class="mv-acc">${mv.acc ? mv.acc + "%" : "—"}</span></a></li>`;
      }).join("")}</ol><a class="btn ghost sm" href="#/moves?type=${tp}">${tr("Todos os golpes", "All moves")} (${moveCount[tp]}) ${ic("arrow")}</a></div>`).join("")}</div>
    </section>

    <section class="card t-mons">
      <div class="card-title">${ic("dex")}<h2>${tr("Pokémon", "Pokémon")} ${esc(label)}</h2><span class="spacer"></span><span class="count"><b>${mons.length}</b></span></div>
      ${mons.length ? `<div class="mon-strip">${mons.slice(0, 16).map((d) => `<a href="#/pokemon/${d.id}" title="${esc(d.name)}">${monImg(d, "", d.name)}<span>${esc(d.name)}</span></a>`).join("")}</div>
        <a class="btn primary" href="#/pokedex?type=${sel[0]}${sel[1] ? "&type2=" + sel[1] : "&type2=none"}" style="margin-top:12px">${t("see_n_mon", { n: mons.length })} ${ic("arrow")}</a>`
        : `<p class="muted">${tr("Nenhum Pokémon com essa combinação exata de tipos.", "No Pokémon with this exact type combination.")}</p>`}
    </section>`;
  };

  el.innerHTML = `
    ${pageHead(t("n_types"), tr("Escolha 1 tipo, ou 2 para um Pokémon de tipo duplo, e veja o que ele aguenta, contra o que ele bate forte e como vencê-lo.", "Pick 1 type, or 2 for a dual-type Pokémon, and see what it withstands, what it hits hard and how to beat it."), tr("Batalha", "Battle"))}
    <div class="tpick-bar"><span class="muted" id="pickHint"></span><span class="spacer"></span><button class="btn ghost sm" id="clearT">${ic("x")} ${t("clear")}</button></div>
    <div class="tpick">${TYPES.map((x) => `<button class="tpick-btn" data-type="${x}" style="--tc:var(--t-${x})">${typeBadge(x)}<span>${esc(typeName(x))}</span><b class="ord"></b></button>`).join("")}</div>
    <div id="calc"></div>
    <section class="section"><div class="card-title">${ic("grid")}<h2>${t("full_chart")}</h2></div><p class="muted">${t("chart_hint")}</p>${chart}</section>`;

  const draw = () => {
    setQs({ t: sel.join(",") });
    el.querySelectorAll(".tpick-btn").forEach((b) => {
      const i = sel.indexOf(b.dataset.type);
      b.classList.toggle("on", i >= 0);
      b.classList.toggle("dim", sel.length > 0 && i < 0);
      b.querySelector(".ord").textContent = sel.length === 2 && i >= 0 ? i + 1 : "";
    });
    el.querySelector("#pickHint").textContent = sel.length
      ? (sel.length === 1 ? tr("Clique em outro tipo para combinar (tipo duplo).", "Click another type to combine (dual type).") : tr("Clique num tipo escolhido para tirar.", "Click a chosen type to remove it."))
      : tr("Nenhum tipo escolhido: veja o resumo de todos abaixo.", "No type chosen: see the overview of all types below.");
    el.querySelector("#clearT").style.visibility = sel.length ? "" : "hidden";
    const calc = el.querySelector("#calc");
    calc.innerHTML = sel.length ? analysis() : cheat();
    calc.classList.remove("tab-body"); void calc.offsetWidth; calc.classList.add("tab-body");
  };
  const pick = (x, replace = false) => {
    sel = replace ? [x] : sel.includes(x) ? sel.filter((y) => y !== x) : [...sel, x].slice(-2);
    draw();
  };
  el.querySelectorAll(".tpick-btn").forEach((b) => b.addEventListener("click", () => pick(b.dataset.type)));
  el.querySelector("#clearT").addEventListener("click", () => { sel = []; draw(); });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pick]");
    if (!b) return;
    pick(b.dataset.pick, true);
    el.querySelector(".tpick").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  const tc = el.querySelector("#tc");
  tc.addEventListener("mouseover", (e) => {
    const cell = e.target.closest("td,th");
    const r = cell?.closest("tr")?.dataset.r, c = cell?.dataset.c;
    tc.querySelectorAll(".hl").forEach((x) => x.classList.remove("hl"));
    if (r != null) tc.querySelector(`tr[data-r="${r}"]`).classList.add("hl");
    if (c != null) tc.querySelectorAll(`[data-c="${c}"]`).forEach((x) => x.classList.add("hl"));
  });
  tc.addEventListener("mouseleave", () => tc.querySelectorAll(".hl").forEach((x) => x.classList.remove("hl")));
  draw();
}

