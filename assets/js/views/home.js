import { getMeta, getDex, getPokemon } from "../data.js";
import { attachSearch } from "../app.js";
import { esc, monImg, typesPlain, dexNum } from "../ui.js";
import { t, num } from "../i18n.js";
import { ic } from "../icons.js";
import { createViewer } from "../viewer.js";

const FEATURED = ["charizard", "lucario", "gengar", "rayquaza", "garchomp", "greninja", "dragonite", "mewtwo", "umbreon", "sylveon", "tyranitar", "gardevoir", "lugia", "metagross", "zoroark", "decidueye", "togekiss", "salamence", "absol", "blaziken"];

export default async function home(el) {
  const [meta, dex] = await Promise.all([getMeta(), getDex()]);
  const impl = dex.filter((p) => p.impl && p.icon);
  const byId = Object.fromEntries(dex.map((p) => [p.id, p]));
  const featured = FEATURED.filter((id) => byId[id]?.icon);
  let heroId = featured[Math.floor(Math.random() * featured.length)] || impl[0]?.id;
  const c = meta.counts || {};
  const packName = meta.kind === "modrinth" ? meta.packName : "Cobblemon";
  const tiles = [
    ["pokedex", "dex", "n_dex", "tile_dex", "#ff5a4e"], ["spawns", "map", "n_spawns", "tile_spawns", "#3fd0b2"],
    ["structures", "castle", "n_structures", "tile_st", "#f7c548"], ["moves", "sword", "n_moves", "tile_moves", "#ff8a4c"],
    ["items", "bag", "n_items", "tile_items", "#9b7bff"], ["types", "flame", "n_types", "tile_types", "#ff5ab4"],
    ["compare", "scale", "n_compare", "tile_compare", "#5aa3ff"], ["faq", "help", "n_faq", "tile_faq", "#7bd96b"],
  ];
  const randomSet = () => Array.from({ length: 12 }, () => impl[Math.floor(Math.random() * impl.length)]);
  const card = (p) => `<a class="mon" href="#/pokemon/${p.id}" style="--tc:var(--t-${p.types[0]})"><span class="num">${dexNum(p.num)}</span>${monImg(p, "", p.name)}<span class="name">${esc(p.name)}</span><span class="types">${typesPlain(p.types)}</span></a>`;

  el.innerHTML = `
  <section class="home-hero">
    <div>
      <div class="eyebrow">${esc(packName)} ${esc(meta.packVersion || "")} · Cobblemon ${esc(meta.cobblemonVersion || meta.ref || "")}</div>
      <h1>${t("home_title_1")} <span class="grad">${esc(packName)}</span> ${t("home_title_2")}</h1>
      <p class="lead">${t("home_lead")}</p>
      <form class="big-search" id="homesearch" autocomplete="off" role="search">
        <div class="field">${ic("search")}<input id="homeq" class="input" type="search" placeholder="${esc(t("home_ph"))}" aria-label="${esc(t("search"))}"></div>
        <div class="suggest" id="homesuggest" hidden></div>
      </form>
      <div class="stats-strip">
        <div class="stat-pill"><b>${num(c.implemented)}</b><span>${t("implemented")}</span></div>
        <div class="stat-pill"><b>${num(c.spawns)}</b><span>${t("spawn_rules")}</span></div>
        <div class="stat-pill"><b>${num(c.structures)}</b><span>${t("structures_lbl")}</span></div>
        <div class="stat-pill"><b>${num(c.moves)}</b><span>${t("moves_n")}</span></div>
      </div>
    </div>
    <div>
      <div class="stage" id="heroStage" style="--tc:var(--t-${byId[heroId]?.types[0] || "normal"})">
        <span class="hint">${ic("rotate")} ${t("drag_rotate")}</span>
        <img class="still" id="heroStill" src="img/icons/${heroId}.png" alt="">
        <div class="stage-tools"><a class="pill-btn" id="heroName" href="#/pokemon/${heroId}">${esc(byId[heroId]?.name || "")} ${ic("arrow")}</a><span class="spacer"></span><button class="pill-btn" id="heroNext" title="${esc(t("shuffle"))}">${ic("sparkles")} ${t("shuffle")}</button></div>
      </div>
    </div>
  </section>

  <div class="tiles">${tiles.map(([r, icon, n, d, col]) => `<a class="tile" href="#/${r}" style="--cc:${col}"><div class="ico">${ic(icon)}</div><h3>${t(n)}</h3><p>${t(d)}</p></a>`).join("")}</div>

  <section class="section">
    <div class="card-title"><h2>${t("random_mon")}</h2><span class="spacer"></span><button class="btn sm" id="reroll">${ic("sparkles")} ${t("shuffle")}</button></div>
    <div class="dex" id="rand">${randomSet().map(card).join("")}</div>
  </section>`;

  attachSearch(el.querySelector("#homesearch"), el.querySelector("#homeq"), el.querySelector("#homesuggest"));
  el.querySelector("#reroll").addEventListener("click", () => { el.querySelector("#rand").innerHTML = randomSet().map(card).join(""); });

  const stage = el.querySelector("#heroStage");
  const still = el.querySelector("#heroStill");
  const viewerP = createViewer(stage, { autoRotate: true, onFail: () => { still.hidden = false; } });
  const showHero = async (id) => {
    heroId = id;
    const d = byId[id];
    stage.style.setProperty("--tc", `var(--t-${d.types[0]})`);
    const nameEl = el.querySelector("#heroName");
    nameEl.innerHTML = `${esc(d.name)} ${ic("arrow")}`;
    nameEl.href = `#/pokemon/${id}`;
    still.src = `img/icons/${id}.png`;
    const [viewer, p] = await Promise.all([viewerP, getPokemon(id).catch(() => null)]);
    if (viewer && p?.look?.[0] && heroId === id) { await viewer.show(p.look[0]); still.hidden = true; }
  };
  showHero(heroId);
  el.querySelector("#heroNext").addEventListener("click", () => {
    const pool = featured.length > 1 ? featured.filter((x) => x !== heroId) : impl.map((p) => p.id);
    showHero(pool[Math.floor(Math.random() * pool.length)]);
  });
}
