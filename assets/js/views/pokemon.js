import { getPokemon, getMisc, getMoves, getAbilities, getItems, getBiomes, dexById, structById } from "../data.js";
import { esc, monImg, types, typeChip, dexNum, labelName, STAT_KEYS, statName, STAT_COLORS, expName, prettyId, TYPES, bucket, catChip, crumbs, emptyBox } from "../ui.js";
import { evoText, spawnBlock, itemName, moveName, effectiveness, multClass, multLabel, posText, structureLink } from "../format.js";
import { t, tr, loc, EN, num } from "../i18n.js";
import { ic } from "../icons.js";
import { createViewer } from "../viewer.js";
import { summonCard } from "./structures.js";

const MOVE_GROUPS = [
  ["level", ["Por nível", "Level up"]], ["tm", ["TM", "TM"]], ["egg", ["Ovo", "Egg"]], ["tutor", ["Tutor", "Tutor"]], ["evolution", ["Ao evoluir", "On evolution"]],
  ["legacy", ["Legado", "Legacy"]], ["special", ["Especial", "Special"]], ["form_change", ["Troca de forma", "Form change"]],
];
const maxStat = (k, b) => (k === "hp" ? 2 * b + 204 : Math.floor((2 * b + 99) * 1.1));
const minStat = (k, b) => (k === "hp" ? 2 * b + 110 : Math.floor((2 * b + 5) * 0.9));

export default async function pokemon(el, id) {
  const [p, misc, moves, abilities, items, biomes, dex, structures] = await Promise.all([
    getPokemon(id), getMisc(), getMoves(), getAbilities(), getItems(), getBiomes(), dexById(), structById().catch(() => ({})),
  ]);
  const ctx = { dex, moves, items, biomes, structures };
  const chainIds = [];
  (function walk(n) { chainIds.push(n.id); (n.to || []).forEach(walk); })(p.chain || { id: p.id });
  const chainData = Object.fromEntries(await Promise.all(chainIds.map(async (cid) => [cid, cid === p.id ? p : await getPokemon(cid).catch(() => null)])));

  const forms = [{ name: t("default_form"), base: true }, ...(p.forms || [])];
  const looks = p.look || [];
  let formIdx = 0, tab = "resumo", shiny = false, female = false;
  // estruturas ligadas a este Pokémon: onde ele nasce (regras de spawn) ou que o listam
  const stIds = new Set(p.spawns.flatMap((s) => s.str || []).map((s) => s.replace(/^#/, "")));
  for (const s of Object.values(structures)) if (s.pokemon?.includes(p.id) || s.summons?.some((m) => m.p === p.id)) stIds.add(s.id);
  const linkedSt = [...stIds].map((sid) => structures[sid]).filter(Boolean);

  const merged = () => {
    const f = forms[formIdx];
    if (f.base) return p;
    return { ...p, ...f, moves: f.moves || p.moves, abilities: f.abilities || p.abilities, stats: f.stats || p.stats, ev: f.ev || p.ev, desc: f.desc || p.desc, descEn: f.descEn || p.descEn, evolutions: f.evolutions?.length ? f.evolutions : p.evolutions, drops: f.drops || p.drops };
  };
  const currentLook = () => {
    const f = forms[formIdx];
    if (!f.base) return looks.find((l) => l.label === f.name) || looks.find((l) => f.aspects?.length && l.a?.join() === f.aspects.join()) || looks[0];
    return (female && looks.find((l) => l.label === "female")) || looks[0];
  };

  const megaItem = () => {
    const f = forms[formIdx];
    if (!f || f.base || !/mega/i.test(f.name)) return "";
    const suf = f.name.toLowerCase().replace(/^.*mega-?/, "");
    const keys = Object.keys(items).filter((k) => {
      const name = k.split(":").pop().replace(/_/g, "");
      return name === `${p.id}ite${suf}` || (!suf && name === `${p.id}ite`);
    });
    const seen = new Set();
    const uniq = keys.filter((k) => { const n = loc(items[k] || {}).toLowerCase(); if (seen.has(n)) return false; seen.add(n); return true; });
    return uniq.length ? `<div class="row" style="gap:6px"><span class="chip violet">${ic("mega")} ${t("mega_stone")}</span> ${uniq.map((k) => itemName(ctx, k)).join(" · ")}</div>` : "";
  };

  // ------------------------------------------------------------ cabeçalho (feito uma vez; o palco 3D é preservado)
  const prev = Object.values(dex).find((d) => d.num === p.num - 1);
  const next = Object.values(dex).find((d) => d.num === p.num + 1);
  el.innerHTML = `
    <div class="row" style="margin-bottom:6px">
      ${crumbs([[t("n_dex"), "#/pokedex"], [p.name]])}
      <span class="spacer"></span>
      ${prev ? `<a class="chip" href="#/pokemon/${prev.id}">${ic("left")} ${esc(prev.name)}</a>` : ""}
      ${next ? `<a class="chip" href="#/pokemon/${next.id}">${esc(next.name)} ${ic("right")}</a>` : ""}
    </div>
    ${p.implemented ? "" : `<div class="notice">${ic("warn")}<div>${t("unimpl_notice")}</div></div>`}
    <section class="hero">
      <div class="stage" id="stage">
        <span class="hint">${looks.length ? `${ic("cube")} ${t("model_3d")}` : ""}</span>
        <img class="still" id="still" src="${p.icon ? `img/icons/${p.id}.png` : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${p.num}.png`}" alt="${esc(p.name)}" onerror="this.onerror=null;this.src='assets/img/icon.svg'">
        <div class="stage-tools">
          ${looks.some((l) => l.s) ? `<button class="pill-btn" id="shinyBtn">${ic("sparkles")} ${t("shiny")}</button>` : ""}
          ${looks.some((l) => l.label === "female") ? `<button class="pill-btn" id="femBtn">♀</button>` : ""}
          <span class="spacer"></span>
          ${looks.length ? `<button class="pill-btn" id="playBtn" title="Play/Pause">${ic("pause")}</button><button class="pill-btn" id="resetBtn" title="Reset">${ic("rotate")}</button>` : ""}
        </div>
      </div>
      <div class="hero-info" id="info"></div>
    </section>
    <div class="tabs" id="tabs"></div>
    <div id="tab" class="tab-body"></div>`;

  const stage = el.querySelector("#stage"), still = el.querySelector("#still");
  let viewer = null;
  const refreshModel = () => {
    if (!viewer) return;
    const look = currentLook();
    if (look) viewer.show(look, shiny).then(() => { still.hidden = true; });
  };
  if (looks.length) {
    createViewer(stage, { onFail: () => { still.hidden = false; } }).then((v) => { viewer = v; refreshModel(); });
    el.querySelector("#playBtn").addEventListener("click", (e) => { const on = viewer?.toggle(); e.currentTarget.innerHTML = ic(on ? "pause" : "play"); });
    el.querySelector("#resetBtn").addEventListener("click", () => viewer?.reset());
    el.querySelector("#shinyBtn")?.addEventListener("click", (e) => { shiny = !shiny; e.currentTarget.classList.toggle("on", shiny); refreshModel(); });
    el.querySelector("#femBtn")?.addEventListener("click", (e) => { female = !female; e.currentTarget.classList.toggle("on", female); refreshModel(); });
  }

  const render = () => {
    const m = merged();
    const total = STAT_KEYS.reduce((a, k) => a + (m.stats?.[k] || 0), 0);
    stage.style.setProperty("--tc", `var(--t-${m.types[0]})`);
    const ratio = p.maleRatio;
    el.querySelector("#info").innerHTML = `
      <div class="num">${dexNum(p.num)} · ${t("gen_n")} ${p.gen}</div>
      <h1>${esc(p.name)}${formIdx ? ` <small>${esc(forms[formIdx].name)}</small>` : ""}</h1>
      <div class="row">${types(m.types)} ${(m.labels || []).filter(labelName).map((l) => `<a class="chip" href="#/pokedex?label=${l}&all=1">${labelName(l)}</a>`).join(" ")} ${p.changedBy ? `<span class="chip warn" title="${esc(t("changed_pack_tip"))}">${ic("star")} ${t("changed_pack")}</span>` : ""}</div>
      ${megaItem()}
      ${loc(m, "desc") ? `<p class="desc">${esc(loc(m, "desc"))}</p>` : ""}
      ${forms.length > 1 ? `<div class="forms-box"><div class="k">${ic("sparkles")} ${tr("Formas", "Forms")} <span class="badge">${forms.length}</span>${forms.some((f) => f.battleOnly) ? `<span class="spacer"></span><small>${ic("sword")} ${tr("só em batalha", "battle only")}</small>` : ""}</div>
        <div class="forms" id="forms">${forms.map((f, i) => `<button data-i="${i}" class="${i === formIdx ? "on" : ""}${f.battleOnly ? " battle" : ""}">${esc(f.name)}${f.battleOnly ? ic("sword") : ""}</button>`).join("")}</div></div>` : ""}
      <div class="facts">
        <div class="fact"><div class="k">${ic("spark")} ${t("k_ability")}</div><div class="v abil">${(m.abilities || []).filter((a, i, arr) => arr.findIndex((b) => b.id === a.id) === i).map((a) => `<a href="#/ability/${a.id}">${esc(loc(abilities[a.id]) || prettyId(a.id))}${a.hidden ? `<span class="hid">${t("hidden")}</span>` : ""}</a>`).join("") || "—"}</div></div>
        <div class="fact"><div class="k">${ic("scale")} ${t("height_weight")}</div><div class="v">${num(m.height / 10)} m · ${num(m.weight / 10)} kg</div></div>
        <div class="fact"><div class="k">${ic("dna")} ${t("gender")}</div><div class="v">${ratio < 0 ? t("genderless") : `♂ ${+(ratio * 100).toFixed(1)}% · ♀ ${+((1 - ratio) * 100).toFixed(1)}%`}</div>${ratio >= 0 ? `<div class="gender-bar"><i style="width:${ratio * 100}%"></i></div>` : ""}</div>
        <div class="fact"><div class="k">${ic("shield")} ${t("catch_rate")}</div><div class="v">${m.catchRate ?? p.catchRate ?? "—"} <small>/ 255</small></div></div>
      </div>`;

    const tabsDef = [["resumo", "chart", t("t_summary")], ["spawn", "map", t("t_spawn"), p.spawns.length], ["evo", "dna", t("t_evo")], ["moves", "sword", t("t_moves")], ["extra", "bag", t("t_extra")]];
    el.querySelector("#tabs").innerHTML = tabsDef.map(([k, icon, n, c]) => `<button data-t="${k}" class="${k === tab ? "on" : ""}">${ic(icon)} ${n}${c != null ? ` <span class="badge">${c}</span>` : ""}</button>`).join("");
    const body = el.querySelector("#tab");
    body.innerHTML = tabs[tab](m, total);
    body.classList.remove("tab-body"); void body.offsetWidth; body.classList.add("tab-body");

    el.querySelectorAll("#tabs button").forEach((b) => b.addEventListener("click", () => { tab = b.dataset.t; render(); }));
    el.querySelectorAll("#forms button").forEach((b) => b.addEventListener("click", () => { formIdx = +b.dataset.i; render(); refreshModel(); }));
    el.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => { tab = b.dataset.goto; render(); el.querySelector("#tabs").scrollIntoView({ behavior: "smooth", block: "start" }); }));
    el.querySelectorAll("#mvseg button").forEach((b) => b.addEventListener("click", () => {
      el.querySelectorAll("#mvseg button").forEach((x) => x.classList.toggle("on", x === b));
      el.querySelectorAll("[data-mg]").forEach((x) => (x.hidden = x.dataset.mg !== b.dataset.g));
    }));
  };

  const findCard = () => {
    if (!linkedSt.length) return "";
    const alt = linkedSt.filter((s) => s.summons?.some((m) => m.p === p.id));
    const rest = linkedSt.filter((s) => !alt.includes(s));
    const radar = (s) => (s.locators || []).filter((l) => l.kind === "item").map((l) => `<span class="chip warn item">${itemName(ctx, l.item)}</span>`).join(" ");
    return `<div class="card${alt.length ? " summon-card" : ""}" style="grid-column:1/-1"><div class="card-title">${ic(alt.length ? "sparkles" : "compass", alt.length ? "" : "compass")}<h2>${alt.length ? tr("Como invocar", "How to summon") : t("find_legendary")}</h2></div>
      ${alt.map((s) => `<div class="summon-where">${ic("castle")} <a href="#/structure/${encodeURIComponent(s.id)}"><b>${esc(loc(s))}</b></a>
          <span class="spacer"></span>${radar(s) || `<code class="mono muted">/locate structure ${esc(s.id)}</code>`}</div>
        ${summonCard(ctx, s, { only: p.id, title: false })}`).join("")}
      ${rest.length ? `${alt.length ? `<h3 class="muted" style="font-size:.85rem;margin:16px 0 8px">${t("find_legendary")}</h3>` : `<p class="muted">${t("st_legend_tip")}</p>`}
      <div class="grid cols-2">${rest.map((s) => `<div class="locator">
        <div class="ico">${ic("castle")}</div>
        <div><h4><a href="#/structure/${encodeURIComponent(s.id)}">${esc(loc(s))}</a></h4>
          <div class="chips">${radar(s) || `<span class="chip">/locate structure ${esc(s.id)}</span>`}</div>
        </div></div>`).join("")}</div>` : ""}</div>`;
  };

  const tabs = {
    resumo: (m, total) => {
      const eff = effectiveness(misc.typechart, m.types);
      const groups = [[4, t("w4")], [2, t("w2")], [0.5, t("w05")], [0.25, t("w025")], [0, t("w0")]];
      const eggNames = EN ? misc.eggGroupsEn || {} : misc.eggGroups || {};
      return `<div class="grid cols-2">
        ${findCard()}
        <div class="card">
          <div class="card-title">${ic("chart")}<h2>${t("base_stats")}</h2></div>
          ${STAT_KEYS.map((k, i) => { const v = m.stats?.[k] || 0; return `<div class="stat"><span>${statName(k)}</span><b>${v}</b><div class="bar" title="Lv.100: ${minStat(k, v)}–${maxStat(k, v)}"><i style="--w:${Math.min(100, (v / 200) * 100)}%;--sc:${STAT_COLORS[i]}"></i></div></div>`; }).join("")}
          <div class="stat total"><span><b>${t("total")}</b></span><b>${total}</b><span></span></div>
          <p class="muted" style="font-size:.8rem;margin:8px 0 0">${t("stat_hint")}</p>
          ${m.ev ? `<div class="chips" style="margin-top:12px"><span class="sub muted" style="font-size:.8rem">${t("ev_yield")}:</span> ${STAT_KEYS.filter((k) => m.ev[k]).map((k) => `<span class="chip green">+${m.ev[k]} ${statName(k)}</span>`).join(" ") || "—"}</div>` : ""}
        </div>
        <div class="card">
          <div class="card-title">${ic("shield")}<h2>${t("weak_res")}</h2></div>
          ${groups.map(([mult, label]) => {
            const ts = Object.keys(eff).filter((tp) => eff[tp] === mult && TYPES.includes(tp));
            return ts.length ? `<h3 style="margin:12px 0 8px;font-size:.85rem" class="muted">${label}</h3><div class="weak">${ts.map((tp) => `<div>${typeChip(tp)}<span class="${multClass(mult)}">${multLabel(mult)}</span></div>`).join("")}</div>` : "";
          }).join("")}
          <p class="muted" style="font-size:.8rem;margin:12px 0 0">${t("no_abil_note")}</p>
        </div>
        <div class="card">
          <div class="card-title">${ic("egg")}<h2>${t("breeding")}</h2></div>
          <dl class="kv">
            <dt>${t("egg_groups")}</dt><dd>${(p.eggGroups || []).map((g) => esc(eggNames[g] || prettyId(g))).join(", ") || "—"}</dd>
            <dt>${t("egg_cycles")}</dt><dd>${p.eggCycles ?? "—"}</dd>
            <dt>${t("growth")}</dt><dd>${expName(p.expGroup)}</dd>
            <dt>${t("base_exp")}</dt><dd>${m.baseExp ?? p.baseExp ?? "—"}</dd>
            <dt>${t("base_friend")}</dt><dd>${p.baseFriendship ?? "—"}</dd>
            ${m.riding || p.riding ? `<dt>${t("rideable")}</dt><dd>${t("can_ride")}</dd>` : ""}
          </dl>
        </div>
        <div class="card">
          <div class="card-title">${ic("map")}<h2>${t("spawn_summary")}</h2></div>
          ${p.spawns.length ? `<div class="chips" style="margin-bottom:10px">${[...new Set(p.spawns.map((s) => s.b))].map((b) => bucket(b)).join(" ")} <span class="chip">${t("lv")} ${esc(spawnLevelRange(p.spawns))}</span></div>
            <div class="chips" style="margin-bottom:14px">${[...new Set(p.spawns.map((s) => posText(s.pos)))].map((x) => `<span class="chip">${ic("pin")}${esc(x)}</span>`).join(" ")}</div>
            <button class="btn" data-goto="spawn">${t("see_where")} ${ic("arrow")}</button>`
          : `<p class="muted">${t("no_spawn")}${p.evolvesFrom ? ` ${t("evolve_from")} ` + p.evolvesFrom.map((e) => `<a href="#/pokemon/${e.id}">${esc(dex[e.id]?.name || e.id)}</a>`).join(", ") + "." : ""}</p>`}
        </div>
      </div>`;
    },

    spawn: () => {
      if (!p.spawns.length) {
        return emptyBox(`${t("no_spawn")}${p.evolvesFrom ? `<br>${t("evolve_from")}: ${p.evolvesFrom.map((e) => `<a href="#/pokemon/${e.id}">${esc(dex[e.id]?.name || e.id)}</a> (${evoText(ctx, e.evo)})`).join("; ")}` : ""}${linkedSt.length ? `<br><br>${linkedSt.map((s) => structureLink(ctx, s.id)).join(" ")}` : ""}`, "map");
      }
      return `<p class="muted">${t("spawn_help")}</p><div class="spawn">${p.spawns.map((s) => spawnBlock(ctx, s)).join("")}</div>`;
    },

    evo: () => {
      const node = (n) => {
        const d = dex[n.id];
        return `<a class="evo-node${n.id === p.id ? " cur" : ""}" href="#/pokemon/${n.id}">${d ? monImg(d, "", d.name) : ""}<b>${esc(d?.name || n.id)}</b>${d ? `<small class="muted">${dexNum(d.num)}</small>` : ""}</a>`;
      };
      const branch = (n) => {
        if (!n.to?.length) return node(n);
        const parent = chainData[n.id];
        return `<div class="evo-step">${node(n)}<div class="evo-branch">${n.to.map((c) => {
          const evs = (parent?.evolutions || []).filter((e) => e.resultId === c.id);
          return `<div class="evo-step"><span class="evo-arrow">${ic("arrow")}<span>${evs.map((e) => evoText(ctx, e)).join(`<br><b>${tr("ou", "or")}</b><br>`)}</span></span>${branch(c)}</div>`;
        }).join("")}</div></div>`;
      };
      const formEvos = (p.forms || []).filter((f) => f.evolutions?.length);
      return `<div class="card"><div class="evo">${p.chain?.to?.length ? branch(p.chain) : `<p class="muted">${esc(p.name)} ${t("no_evo")}</p>`}</div></div>
        ${formEvos.length ? `<div class="card section"><h2>${t("form_evos")}</h2>${formEvos.map((f) => f.evolutions.map((e) => `<p><b>${esc(f.name)}</b> → ${monNameLink(dex, e.resultId, e.result)}: ${evoText(ctx, e)}</p>`).join("")).join("")}</div>` : ""}
        ${(p.evolutions || []).some((e) => e.moves?.length) ? `<div class="card section"><h2>${t("evo_moves")}</h2>${p.evolutions.filter((e) => e.moves?.length).map((e) => `<p>${monNameLink(dex, e.resultId, e.result)}: ${e.moves.map((mv) => moveName(ctx, mv)).join(", ")}</p>`).join("")}</div>` : ""}`;
    },

    moves: (m) => {
      const groups = MOVE_GROUPS.filter(([k]) => m.moves?.[k]?.length);
      if (!groups.length) return emptyBox(t("no_moves"), "sword");
      const row = (mv, lv) => {
        const d = moves[mv] || {};
        return `<tr>${lv !== undefined ? `<td class="num">${lv}</td>` : ""}<td>${moveName(ctx, mv)}</td><td>${d.type ? typeChip(d.type) : ""}</td><td>${catChip(d.cat)}</td><td class="num">${d.pow ?? "—"}</td><td class="num">${d.acc ?? "—"}</td><td class="num">${d.pp ?? "—"}</td></tr>`;
      };
      const nm = (x) => loc(moves[x]) || x;
      return `<div class="seg wrap" id="mvseg" style="margin-bottom:12px">${groups.map(([k, n], i) => `<button data-g="${k}" class="${i ? "" : "on"}">${n[EN ? 1 : 0]} <span class="badge">${m.moves[k].length}</span></button>`).join("")}</div>
        ${groups.map(([k], i) => `<div class="table-wrap" data-mg="${k}" ${i ? "hidden" : ""}><table><thead><tr>${k === "level" ? `<th class="num">${t("lv")}</th>` : ""}<th>${t("move")}</th><th>${t("type")}</th><th>${t("category")}</th><th class="num">${t("power")}</th><th class="num">${t("accuracy")}</th><th class="num">PP</th></tr></thead>
          <tbody>${k === "level" ? m.moves.level.map(([lv, mv]) => row(mv, lv)).join("") : [...m.moves[k]].sort((a, b) => nm(a).localeCompare(nm(b))).map((mv) => row(mv)).join("")}</tbody></table></div>`).join("")}`;
    },

    extra: (m) => {
      const drops = m.drops || p.drops;
      const b = p.behaviour || {};
      const yes = (v) => (v ? t("yes") : t("no"));
      return `<div class="grid cols-2">
        <div class="card"><div class="card-title">${ic("bag")}<h2>${t("drops")}</h2></div>
          ${drops?.entries?.length ? `<p class="muted">${t("up_to_drops", { n: drops.amount ?? "?" })}</p><div class="table-wrap"><table><thead><tr><th>Item</th><th>${t("quantity")}</th><th class="num">${t("chance")}</th></tr></thead><tbody>
            ${drops.entries.map((d) => `<tr><td>${itemName(ctx, d.item)}</td><td>${esc(d.quantityRange || "1")}</td><td class="num">${d.percentage != null ? d.percentage + "%" : "—"}</td></tr>`).join("")}</tbody></table></div>`
          : `<p class="muted">${t("no_drops")}</p>`}
        </div>
        <div class="card"><div class="card-title">${ic("leaf")}<h2>${t("behaviour")}</h2></div>
          <dl class="kv">
            <dt>${t("sleeps")}</dt><dd>${yes(b.canSleep)}${b.sleepTimes ? ` <small>(${esc(b.sleepTimes.join(", "))})</small>` : ""}</dd>
            <dt>${t("flies")}</dt><dd>${yes(b.canFly)}</dd>
            <dt>${t("swims")}</dt><dd>${b.canSwim === undefined ? t("yes") : yes(b.canSwim)}${b.breatheUnderwater ? ` · ${t("breathes_water")}` : ""}</dd>
            ${b.canWalkOnWater ? `<dt>${t("walks_water")}</dt><dd>${t("yes")}</dd>` : ""}
            ${b.canWalkOnLava ? `<dt>${t("walks_lava")}</dt><dd>${t("yes")}</dd>` : ""}
            ${b.avoidsLand ? `<dt>${t("avoids_land")}</dt><dd>${t("yes")}</dd>` : ""}
            ${b.herdMax ? `<dt>${t("herd")}</dt><dd>${t("up_to")} ${b.herdMax}</dd>` : ""}
            ${b.defendsOwner ? `<dt>${t("defends")}</dt><dd>${t("yes")}</dd>` : ""}
          </dl>
        </div>
      </div>`;
    },
  };

  render();
}

function spawnLevelRange(spawns) {
  let lo = Infinity, hi = -Infinity;
  for (const s of spawns) { const [a, b] = String(s.lv).split("-").map(Number); if (a < lo) lo = a; if ((b || a) > hi) hi = b || a; }
  return isFinite(lo) ? `${lo}–${hi}` : "?";
}
function monNameLink(dex, id, raw) {
  const d = dex[id];
  return d ? `<a href="#/pokemon/${id}">${esc(d.name)}</a>${String(raw).includes(" ") ? ` <small>(${esc(String(raw).split(" ").slice(1).join(" "))})</small>` : ""}` : esc(raw);
}
