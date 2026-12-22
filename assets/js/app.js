// Roteador (hash), moldura (topo + barra lateral), busca global e idioma.
import { getDex, getMoves, getAbilities, getItems, getMeta, getStructures } from "./data.js";
import { esc, monImg, norm, debounce, dexNum, enhance, emptyBox, itemImg } from "./ui.js";
import { t, tr, lang, setLang, loc, EN, locale } from "./i18n.js";
import { ic } from "./icons.js";

const routes = {
  "": () => import("./views/home.js"),
  pokedex: () => import("./views/pokedex.js"),
  pokemon: () => import("./views/pokemon.js"),
  spawns: () => import("./views/spawns.js"),
  structures: () => import("./views/structures.js"),
  structure: () => import("./views/structures.js").then((m) => ({ default: m.detail })),
  moves: () => import("./views/moves.js"),
  move: () => import("./views/moves.js").then((m) => ({ default: m.detail })),
  abilities: () => import("./views/abilities.js"),
  ability: () => import("./views/abilities.js").then((m) => ({ default: m.detail })),
  items: () => import("./views/items.js"),
  item: () => import("./views/items.js").then((m) => ({ default: m.detail })),
  types: () => import("./views/types.js"),
  more: () => import("./views/more.js").then((m) => ({ default: m.berries })),
  berries: () => import("./views/more.js").then((m) => ({ default: m.berries })),
  fossils: () => import("./views/more.js").then((m) => ({ default: m.fossils })),
  natures: () => import("./views/more.js").then((m) => ({ default: m.natures })),
  compare: () => import("./views/compare.js"),
  faq: () => import("./views/faq.js"),
};

// ------------------------------------------------------------- barra lateral
const NAV = [
  ["g_explore", [["", "home", "n_home"], ["pokedex", "dex", "n_dex", "dex"], ["spawns", "map", "n_spawns"], ["structures", "castle", "n_structures", "st"]]],
  ["g_battle", [["moves", "sword", "n_moves", "mv"], ["abilities", "spark", "n_abilities"], ["types", "flame", "n_types"], ["natures", "leaf", "n_natures"], ["compare", "scale", "n_compare"]]],
  ["g_world", [["items", "bag", "n_items"], ["berries", "berry", "n_berries"], ["fossils", "bone", "n_fossils"]]],
  ["g_help", [["faq", "help", "n_faq"]]],
];
const ALIAS = { pokemon: "pokedex", structure: "structures", move: "moves", ability: "abilities", item: "items", more: "berries" };

const sidebar = document.getElementById("sidebar");
sidebar.innerHTML = NAV.map(([g, links]) => `<div class="nav-group"><div class="nav-title">${t(g)}</div>${links.map(([r, icon, label, cnt]) =>
  `<a class="nav-link" href="#/${r}" data-r="${r}" data-tip="${esc(t(label))}">${ic(icon)}<span class="label">${t(label)}</span>${cnt ? `<span class="count" data-c="${cnt}"></span>` : ""}</a>`).join("")}</div>`).join("")
  + `<div class="sidebar-foot" id="sideFoot"></div>`;

const root = document.documentElement;
const menuBtn = document.getElementById("menuBtn");
const mobile = () => matchMedia("(max-width: 980px)").matches;
const drawMenuIcon = () => { menuBtn.innerHTML = ic(mobile() ? "menu" : "sidebar"); menuBtn.setAttribute("aria-label", t(mobile() ? "menu" : "collapse")); };
drawMenuIcon();
addEventListener("resize", debounce(drawMenuIcon, 100));
menuBtn.addEventListener("click", () => {
  if (mobile()) root.classList.toggle("drawer");
  else {
    root.classList.toggle("mini");
    localStorage.setItem("sidebar", root.classList.contains("mini") ? "mini" : "full");
  }
  menuBtn.setAttribute("aria-expanded", String(!root.classList.contains("mini")));
});
document.getElementById("scrim").addEventListener("click", () => root.classList.remove("drawer"));

// idioma
document.querySelectorAll("#langSwitch button").forEach((b) => {
  b.classList.toggle("on", b.dataset.l === lang);
  b.addEventListener("click", () => b.dataset.l !== lang && setLang(b.dataset.l));
});

// ------------------------------------------------------------- roteador
const view = document.getElementById("view");
let navToken = 0, lastPath = null;

async function router() {
  const token = ++navToken;
  const [pathPart] = location.hash.replace(/^#\/?/, "").split("?");
  const [name, ...rest] = pathPart.split("/");
  const param = decodeURIComponent(rest.join("/"));
  const loader = routes[name] || routes[""];
  const active = ALIAS[name] ?? (routes[name] ? name : "");
  document.querySelectorAll(".nav-link").forEach((a) => a.classList.toggle("active", a.dataset.r === active));
  root.classList.remove("drawer");
  if (pathPart !== lastPath) view.innerHTML = `<div class="skeleton" style="height:46px;width:40%;margin-bottom:22px"></div><div class="loading-grid">${"<div class=\"skeleton\"></div>".repeat(10)}</div>`;
  try {
    const mod = await loader();
    if (token !== navToken) return;
    const html = await mod.default(view, param);
    if (token !== navToken) return;
    if (typeof html === "string") view.innerHTML = html;
    enhance(view);
  } catch (e) {
    console.error(e);
    if (token === navToken) view.innerHTML = emptyBox(`<h2>${t("oops")}</h2><p>${esc(e.message)}</p><a class="btn" href="#/">${t("back_home")}</a>`, "warn");
  }
  if (pathPart !== lastPath) {
    window.scrollTo(0, 0);
    view.classList.remove("enter"); void view.offsetWidth; view.classList.add("enter");
  }
  lastPath = pathPart;
}
addEventListener("hashchange", router);
router();

// ------------------------------------------------------------- busca global
let index = null;
async function buildIndex() {
  if (index) return index;
  const [dex, moves, abilities, items, structures] = await Promise.all([getDex(), getMoves(), getAbilities(), getItems(), getStructures().catch(() => [])]);
  const other = (o) => (EN ? (o.name !== o.en ? o.name : "") : o.en && o.en !== o.name ? o.en : "");
  index = [
    ...dex.map((p) => ({ k: "k_pokemon", label: p.name, sub: dexNum(p.num), href: `#/pokemon/${p.id}`, n: norm(p.name + " " + p.id), num: p.num, w: p.impl ? 0 : 1, mon: p })),
    ...structures.map((s) => ({ k: "k_structure", icon: "castle", label: loc(s), sub: s.ns, href: `#/structure/${encodeURIComponent(s.id)}`, n: norm(s.name + " " + (s.en || "") + " " + s.id), w: 2 })),
    ...Object.entries(moves).filter(([, m]) => m.n > 0).map(([id, m]) => ({ k: "k_move", icon: "sword", label: loc(m), sub: other(m), href: `#/move/${id}`, n: norm(m.name + " " + m.en), w: 3 })),
    ...Object.entries(abilities).filter(([, a]) => a.holders).map(([id, a]) => ({ k: "k_ability", icon: "spark", label: loc(a), sub: other(a), href: `#/ability/${id}`, n: norm(a.name + " " + a.en), w: 4 })),
    ...Object.entries(items).filter(([, i]) => !i.mc).map(([id, i]) => ({ k: "k_item", icon: "bag", img: i.img ? itemImg(id, i) : "", label: loc(i), sub: other(i), href: `#/item/${id}`, n: norm(i.name + " " + (i.en || "") + " " + id), w: 5 })),
  ];
  return index;
}

export async function search(q, limit = 12) {
  const idx = await buildIndex();
  const n = norm(q.trim());
  if (!n) return [];
  const num = /^#?\d+$/.test(n) ? parseInt(n.replace("#", "")) : null;
  const res = [];
  for (const it of idx) {
    let score = -1;
    if (num != null && it.num === num) score = 0;
    else {
      const i = it.n.indexOf(n);
      if (i === 0) score = 1;
      else if (i > 0) score = it.n[i - 1] === " " ? 2 : 3;
    }
    if (score >= 0) res.push([score * 10 + it.w, it]);
  }
  return res.sort((a, b) => a[0] - b[0] || a[1].label.localeCompare(b[1].label)).slice(0, limit).map((r) => r[1]);
}

export function attachSearch(form, input, box) {
  let sel = -1;
  const draw = async () => {
    const results = await search(input.value);
    sel = -1;
    if (!results.length) { box.hidden = !input.value.trim(); box.innerHTML = input.value.trim() ? emptyBox(t("nothing")) : ""; return; }
    box.innerHTML = results.map((r) => `<a href="${r.href}">${r.mon ? monImg(r.mon) : `<span class="sico">${r.img || ic(r.icon)}</span>`}<span><b>${esc(r.label)}</b> <small>${esc(r.sub)}</small></span><span class="kind">${t(r.k)}</span></a>`).join("");
    box.hidden = false;
  };
  input.addEventListener("input", debounce(draw, 90));
  input.addEventListener("focus", () => input.value && draw());
  input.addEventListener("keydown", (e) => {
    const links = box.querySelectorAll("a");
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      sel = Math.max(0, Math.min(links.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1)));
      links.forEach((l, i) => l.classList.toggle("sel", i === sel));
      links[sel]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Escape") { box.hidden = true; input.blur(); }
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const target = box.querySelectorAll("a")[Math.max(sel, 0)];
    if (target) location.hash = target.getAttribute("href");
    else if (input.value.trim()) location.hash = `#/pokedex?q=${encodeURIComponent(input.value.trim())}`;
    box.hidden = true; input.blur();
  });
  box.addEventListener("click", (e) => { if (e.target.closest("a")) { box.hidden = true; input.value = ""; } });
  document.addEventListener("click", (e) => { if (!form.contains(e.target)) box.hidden = true; });
}

const q = document.getElementById("q");
q.placeholder = t("search_ph");
q.setAttribute("aria-label", t("search"));
document.getElementById("topfield").insertAdjacentHTML("afterbegin", ic("search"));
attachSearch(document.getElementById("topsearch"), q, document.getElementById("suggest"));

document.addEventListener("keydown", (e) => {
  if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
    e.preventDefault();
    (document.getElementById("homeq") || q).focus();
  }
});

// ------------------------------------------------------------- rodapé e contadores
const footer = document.getElementById("footer");
footer.innerHTML = `<p>${t("footer_fan")}</p><p>${t("footer_art")} <span id="credits"></span></p><p id="meta" class="muted"></p>`;

getMeta().then((m) => {
  const built = new Date(m.builtAt).toLocaleDateString(locale);
  document.getElementById("meta").innerHTML = m.kind === "modrinth"
    ? `${t("data_from")} <a href="${esc(m.packUrl)}" target="_blank" rel="noopener">${esc(m.packName)}</a> ${esc(m.packVersion)} (Cobblemon ${esc(m.cobblemonVersion)}, Minecraft ${esc(m.minecraft)}) · ${t("updated")} ${built}`
    : `Cobblemon ${esc(m.ref)} · ${t("updated")} ${built}`;
  if (m.kind === "modrinth") {
    document.title = `CobbleDex — ${tr("Guia do", "Guide to")} ${m.packName}`;
    document.getElementById("packTag").textContent = `${m.packName} ${m.packVersion}`;
  } else document.getElementById("packTag").textContent = `Cobblemon ${m.ref}`;
  document.getElementById("credits").innerHTML = (m.assetCredits || []).map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a> (<a href="${esc(x.licenseUrl)}" target="_blank" rel="noopener">${esc(x.license)}</a>)`).join(" · ")
    + ` · <a href="https://github.com/PokeAPI/sprites" target="_blank" rel="noopener">PokeAPI/sprites</a>`;
  const c = m.counts || {};
  const set = (k, v) => { const el = document.querySelector(`[data-c="${k}"]`); if (el && v) el.textContent = v; };
  set("dex", c.implemented); set("st", c.structures); set("mv", c.moves);
  document.getElementById("sideFoot").innerHTML = m.kind === "modrinth"
    ? `<b>${esc(m.packName)} ${esc(m.packVersion)}</b><br>Cobblemon ${esc(m.cobblemonVersion)} · MC ${esc(m.minecraft)}`
    : `Cobblemon ${esc(m.ref || "")}`;
}).catch(() => {});
