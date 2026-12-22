// Utilitários de interface: escape, tipos, imagens, nomes legíveis, selects personalizados.
import { EN, t, tr } from "./i18n.js";
import { ic } from "./icons.js";
import { typeIcon, typeBadge } from "./typeicons.js";
export { typeIcon, typeBadge };

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const TYPES = ["normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy"];
const TYPE_PT = {
  normal: "Normal", fire: "Fogo", water: "Água", electric: "Elétrico", grass: "Planta", ice: "Gelo", fighting: "Lutador",
  poison: "Venenoso", ground: "Terrestre", flying: "Voador", psychic: "Psíquico", bug: "Inseto", rock: "Pedra", ghost: "Fantasma",
  dragon: "Dragão", dark: "Sombrio", steel: "Aço", fairy: "Fada",
};
export const typeName = (tp) => (EN ? tp.charAt(0).toUpperCase() + tp.slice(1) : TYPE_PT[tp] || tp);
export const typeChip = (tp, link = true) => {
  const tag = link ? "a" : "span";
  const href = link ? ` href="#/pokedex?type=${tp}"` : "";
  return `<${tag} class="type"${href} style="--tc:var(--t-${tp})">${typeIcon(tp)}${esc(typeName(tp))}</${tag}>`;
};
export const types = (arr = []) => arr.map((tp) => typeChip(tp)).join(" ");
export const typesPlain = (arr = []) => arr.map((tp) => typeChip(tp, false)).join(" ");

// ------------------------------------------------------------- imagens
const SPRITE = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon";
const FALLBACK = "assets/img/icon.svg";
/** Ícone do Pokémon: o render do modelo 3D do mod (img/icons) ou, sem modelo, o sprite da PokeAPI. */
export const iconSrc = (p) => (p?.icon ? `img/icons/${p.id}.png` : `${SPRITE}/${p?.num}.png`);
export const monImg = (p, cls = "", alt = "") =>
  `<img class="${p?.icon ? "" : "pixel "}${cls}" src="${iconSrc(p)}" alt="${esc(alt)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${FALLBACK}'">`;

/** Ícone de um item: textura extraída do mod (img/items) ou, para itens vanilla, a textura do Minecraft. */
const MC_TEX = "https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@1.21.1/assets/minecraft/textures";
export function itemSrc(key, it) {
  const k = String(key || "").replace(/^#/, "");
  const [n, id] = k.includes(":") ? k.split(":") : ["cobblemon", k];
  if (it?.img) return `img/items/${n}/${id}.png`;
  if (n === "minecraft") return `${MC_TEX}/item/${id}.png`;
  return "";
}
export const itemImg = (key, it, cls = "") => {
  const src = itemSrc(key, it);
  const k = String(key || "");
  const fb = k.startsWith("minecraft:") ? ` data-fb="${MC_TEX}/block/${esc(k.split(":")[1])}.png"` : "";
  return src
    ? `<img class="ii ${cls}" src="${esc(src)}" alt="" loading="lazy" decoding="async"${fb} onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.dataset.fb=''}else{this.replaceWith(Object.assign(document.createElement('i'),{className:'ii ii-none ${cls}'}))}">`
    : `<i class="ii ii-none ${cls}"></i>`;
};
export const dexNum = (n) => "#" + String(n).padStart(4, "0");

// ------------------------------------------------------------- rótulos
const BUCKETS = { common: ["Comum", "Common"], uncommon: ["Incomum", "Uncommon"], rare: ["Raro", "Rare"], "ultra-rare": ["Ultra-raro", "Ultra-rare"], boss: ["Chefe", "Boss"] };
export const BUCKET_KEYS = Object.keys(BUCKETS);
export const bucketName = (b) => (BUCKETS[b] ? BUCKETS[b][EN ? 1 : 0] : b);
export const bucket = (b) => `<span class="bucket b-${esc(b)}">${esc(bucketName(b))}</span>`;

const LABELS = {
  legendary: ["Lendário", "Legendary"], mythical: ["Mítico", "Mythical"], starter: ["Inicial", "Starter"], fossil: ["Fóssil", "Fossil"],
  baby: ["Bebê", "Baby"], paradox: ["Paradoxo", "Paradox"], ultra_beast: ["Ultracriatura", "Ultra Beast"], restricted: ["Restrito", "Restricted"],
  powerhouse: ["Pseudo-lendário", "Pseudo-legendary"], kantonian_form: ["Forma de Kanto", "Kantonian form"], alolan_form: ["Forma de Alola", "Alolan form"],
  galarian_form: ["Forma de Galar", "Galarian form"], hisuian_form: ["Forma de Hisui", "Hisuian form"], paldean_form: ["Forma de Paldea", "Paldean form"],
  johtonian_form: ["Forma de Johto", "Johtonian form"], hoennian_form: ["Forma de Hoenn", "Hoennian form"], sinnohan_form: ["Forma de Sinnoh", "Sinnohan form"],
  unovan_form: ["Forma de Unova", "Unovan form"], kalosian_form: ["Forma de Kalos", "Kalosian form"], regional: ["Regional", "Regional"],
  mega: ["Mega", "Mega"], gmax: ["Gigantamax", "Gigantamax"], customized_official: ["Customizado", "Customized"],
};
export const labelName = (l) => (LABELS[l] ? LABELS[l][EN ? 1 : 0] : null);

export const STAT_KEYS = ["hp", "attack", "defence", "special_attack", "special_defence", "speed"];
const STATS = { hp: ["PV", "HP"], attack: ["Ataque", "Attack"], defence: ["Defesa", "Defense"], special_attack: ["At. Esp.", "Sp. Atk"], special_defence: ["Def. Esp.", "Sp. Def"], speed: ["Velocidade", "Speed"] };
export const statName = (k) => (STATS[k] ? STATS[k][EN ? 1 : 0] : k);
export const STAT_SHORT = EN ? ["HP", "Atk", "Def", "SpA", "SpD", "Spe"] : ["PV", "Atq", "Def", "AtE", "DfE", "Vel"];
export const STAT_COLORS = ["#ff5f5f", "#ff9a4d", "#f7d046", "#5aa3ff", "#7bd96b", "#ff6fb1"];

const EXP = { erratic: ["Errático", "Erratic"], fast: ["Rápido", "Fast"], medium_fast: ["Médio-rápido", "Medium fast"], medium_slow: ["Médio-lento", "Medium slow"], slow: ["Lento", "Slow"], fluctuating: ["Flutuante", "Fluctuating"] };
export const expName = (k) => (EXP[k] ? EXP[k][EN ? 1 : 0] : prettyId(k));

const CATS = { Physical: ["Físico", "Physical"], Special: ["Especial", "Special"], Status: ["Status", "Status"] };
export const catChip = (c) => (c ? `<span class="cat cat-${c}">${CATS[c] ? CATS[c][EN ? 1 : 0] : c}</span>` : "");
export const CAT_KEYS = Object.keys(CATS);
export const catName = (c) => (CATS[c] ? CATS[c][EN ? 1 : 0] : c);

export const prettyId = (s) => String(s ?? "").replace(/^#/, "").replace(/^[a-z0-9_.-]+:/, "").replace(/[/_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// ------------------------------------------------------------- URL
export function qs() {
  const q = location.hash.split("?")[1] || "";
  return new URLSearchParams(q);
}
export function setQs(params) {
  const [path] = location.hash.split("?");
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== "" && v != null && v !== false) p.set(k, v);
  const s = p.toString();
  history.replaceState(null, "", (path || "#/") + (s ? "?" + s : ""));
}

export const debounce = (fn, ms = 150) => { let tm; return (...a) => { clearTimeout(tm); tm = setTimeout(() => fn(...a), ms); }; };

// ------------------------------------------------------------- blocos
export const pageHead = (title, lead = "", eyebrow = "", right = "") => `
  <header class="page-head"><div>${eyebrow ? `<div class="eyebrow">${esc(eyebrow)}</div>` : ""}<h1>${title}</h1>${lead ? `<p>${lead}</p>` : ""}</div>${right}</header>`;
export const crumbs = (items) => `<nav class="crumbs">${items.map(([label, href]) => (href ? `<a href="${href}">${esc(label)}</a>` : `<span>${esc(label)}</span>`)).join(ic("right"))}</nav>`;
export const field = (label, control) => `<label>${esc(label)}${control}</label>`;
export const searchInput = (id, value, ph) => `<div class="field">${ic("search")}<input class="input" id="${id}" type="search" value="${esc(value)}" placeholder="${esc(ph)}" autocomplete="off"></div>`;
export const switchEl = (id, label, checked) => `<label class="switch"><input type="checkbox" id="${id}"${checked ? " checked" : ""}> ${esc(label)}</label>`;
export const emptyBox = (html, icon = "search") => `<div class="empty">${ic(icon)}<div>${html}</div></div>`;
export const loadingGrid = (n = 12) => `<div class="loading-grid">${"<div class=\"skeleton\"></div>".repeat(n)}</div>`;

/** Ordenação simples de tabela por cabeçalhos com data-sort. */
export function sortableTable(root, rows, render, initial) {
  let key = initial?.key, dir = initial?.dir || 1;
  const tbody = root.querySelector("tbody");
  const ths = root.querySelectorAll("th[data-sort]");
  const draw = () => {
    const sorted = key ? [...rows].sort((a, b) => {
      const x = a[key], y = b[key];
      if (x == null) return 1; if (y == null) return -1;
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), EN ? "en" : "pt")) * dir;
    }) : rows;
    tbody.innerHTML = sorted.map(render).join("");
    ths.forEach((th) => { th.classList.toggle("sorted-asc", th.dataset.sort === key && dir > 0); th.classList.toggle("sorted-desc", th.dataset.sort === key && dir < 0); });
  };
  ths.forEach((th) => th.addEventListener("click", () => {
    const k = th.dataset.sort;
    dir = key === k ? -dir : (th.dataset.desc ? -1 : 1);
    key = k;
    draw();
  }));
  draw();
  return { redraw: (newRows) => { rows = newRows; draw(); } };
}

/** Renderização incremental de listas grandes ("mostrar mais"), com carga automática ao rolar. */
export function paged(container, items, renderItem, pageSize = 120) {
  let shown = 0;
  const btn = document.createElement("button");
  btn.className = "btn more-btn";
  const more = () => {
    const next = items.slice(shown, shown + pageSize);
    container.insertAdjacentHTML("beforeend", next.map(renderItem).join(""));
    shown += next.length;
    btn.innerHTML = `${ic("chev")} ${t("show_more")} <small>(${items.length - shown} ${t("remaining")})</small>`;
    btn.hidden = shown >= items.length;
  };
  container.innerHTML = "";
  (container.closest(".table-wrap") || container).after(btn);
  btn.onclick = more;
  more();
  const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => { if (es[0].isIntersecting && !btn.hidden) more(); }, { rootMargin: "600px" }) : null;
  io?.observe(btn);
  return () => { io?.disconnect(); btn.remove(); };
}

// ------------------------------------------------------------- select personalizado
let openSel = null;
document.addEventListener("click", (e) => { if (openSel && !openSel.contains(e.target)) closeSel(openSel); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && openSel) closeSel(openSel, true); });
function closeSel(w, focus) { w.classList.remove("open", "up"); w.querySelector(".select-btn").setAttribute("aria-expanded", "false"); if (focus) w.querySelector(".select-btn").focus(); if (openSel === w) openSel = null; }

/** Troca cada <select class="input"> dentro de root por um dropdown estilizado. O select original continua
 *  escondido e recebe value + evento "change", então o código das páginas não muda. */
export function enhance(root = document) {
  root.querySelectorAll("select.input:not([data-enh])").forEach((sel) => {
    sel.dataset.enh = "1";
    const w = document.createElement("div");
    w.className = "select";
    sel.replaceWith(w);
    w.innerHTML = `<button type="button" class="select-btn" aria-haspopup="listbox" aria-expanded="false"><span class="val"></span>${ic("chev", "chev")}</button><div class="select-menu" role="listbox"></div>`;
    w.prepend(sel);
    const btn = w.querySelector(".select-btn"), menu = w.querySelector(".select-menu"), val = btn.querySelector(".val");
    const many = sel.options.length > 12;
    let hl = -1;
    const optHtml = (o, i) => `<div class="select-opt${o.selected ? " sel" : ""}" role="option" data-i="${i}">${o.dataset.color ? `<span class="dot" style="background:${o.dataset.color};color:${o.dataset.color}"></span>` : ""}<span>${esc(o.textContent)}</span></div>`;
    const build = () => {
      const opts = [...sel.options];
      let html = "";
      for (const child of sel.children) {
        if (child.tagName === "OPTGROUP") html += `<div class="select-group">${esc(child.label)}</div>` + [...child.children].map((o) => optHtml(o, opts.indexOf(o))).join("");
        else html += optHtml(child, opts.indexOf(child));
      }
      menu.innerHTML = (many ? `<input class="input search" type="search" placeholder="${esc(t("search"))}…">` : "") + `<div class="opts">${html}</div>`;
      const s = menu.querySelector(".search");
      if (s) s.addEventListener("input", () => {
        const n = norm(s.value);
        menu.querySelectorAll(".select-opt").forEach((el) => (el.hidden = n && !norm(el.textContent).includes(n)));
        menu.querySelectorAll(".select-group").forEach((g) => {
          let el = g.nextElementSibling, any = false;
          while (el && !el.classList.contains("select-group")) { if (!el.hidden) any = true; el = el.nextElementSibling; }
          g.hidden = !any;
        });
      });
    };
    const sync = () => {
      const o = sel.options[sel.selectedIndex];
      val.textContent = o ? o.textContent : "";
      val.classList.toggle("placeholder", !sel.value);
      btn.style.setProperty("--dc", o?.dataset.color || "");
      if (o?.dataset.color) val.innerHTML = `<span class="dot" style="display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:7px;background:${o.dataset.color};box-shadow:0 0 8px ${o.dataset.color}"></span>${esc(o.textContent)}`;
    };
    sel._sync = sync;
    const visible = () => [...menu.querySelectorAll(".select-opt")].filter((x) => !x.hidden);
    const setHl = (i) => { const v = visible(); hl = Math.max(0, Math.min(v.length - 1, i)); v.forEach((x, j) => x.classList.toggle("hl", j === hl)); v[hl]?.scrollIntoView({ block: "nearest" }); };
    const open = () => {
      if (openSel && openSel !== w) closeSel(openSel);
      build();
      w.classList.add("open"); btn.setAttribute("aria-expanded", "true"); openSel = w;
      const r = btn.getBoundingClientRect();
      w.classList.toggle("up", window.innerHeight - r.bottom < 320 && r.top > 340);
      const cur = menu.querySelector(".select-opt.sel");
      hl = visible().indexOf(cur);
      cur?.scrollIntoView({ block: "nearest" });
      menu.querySelector(".search")?.focus();
    };
    const choose = (i) => {
      sel.selectedIndex = i;
      sync(); closeSel(w, true);
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    };
    btn.addEventListener("click", () => (w.classList.contains("open") ? closeSel(w) : open()));
    menu.addEventListener("click", (e) => { const o = e.target.closest(".select-opt"); if (o) choose(+o.dataset.i); });
    w.addEventListener("keydown", (e) => {
      if (!w.classList.contains("open")) { if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key) && e.target === btn) { e.preventDefault(); open(); } return; }
      if (e.key === "ArrowDown") { e.preventDefault(); setHl(hl + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setHl(hl - 1); }
      else if (e.key === "Enter") { e.preventDefault(); const o = visible()[hl]; if (o) choose(+o.dataset.i); }
      else if (e.key === "Tab") closeSel(w);
    });
    sync();
  });
}
/** Atualiza o texto de um select personalizado depois de mudar o value por código. */
export const syncSelect = (sel) => sel?._sync?.();

// ------------------------------------------------------------- aviso rápido
let toastEl;
export function toast(msg) {
  if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "toast"; document.body.append(toastEl); }
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastEl._t);
  toastEl._t = setTimeout(() => toastEl.classList.remove("show"), 1600);
}
export function copyText(txt) {
  (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => toast(t("copied")), () => toast(txt));
}

export { tr };
