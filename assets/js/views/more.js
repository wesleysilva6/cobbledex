import { load, getMisc, getBiomes, getItems, dexById } from "../data.js";
import { esc, monImg, itemImg, typesPlain, statName, prettyId, pageHead, dexNum, qs, setQs, debounce, norm, field, searchInput, emptyBox } from "../ui.js";
import { biomeName, berryGrove, itemName } from "../format.js";
import { t, tr, loc, EN } from "../i18n.js";
import { ic } from "../icons.js";

const MULCH = { humid: ["Úmido", "Humid"], growth: ["Crescimento", "Growth"], rich: ["Rico", "Rich"], loamy: ["Argiloso", "Loamy"], coarse: ["Grosso", "Coarse"], peat: ["Turfa", "Peat"], sandy: ["Arenoso", "Sandy"], surprise: ["Surpresa", "Surprise"] };
const FLAVOR = { SPICY: ["Picante", "Spicy", "#ff6a4d"], DRY: ["Seco", "Dry", "#5aa3ff"], SWEET: ["Doce", "Sweet", "#ff7eb6"], BITTER: ["Amargo", "Bitter", "#7bd96b"], SOUR: ["Azedo", "Sour", "#f7d046"] };
const L = (a) => a[EN ? 1 : 0];

export async function berries(el) {
  const [list, biomes, items] = await Promise.all([load("berries"), getBiomes(), getItems()]);
  const ctx = { biomes, items };
  const range = (r) => (r ? (r.min === r.max ? r.min : `${r.min}–${r.max}`) : "—");
  const p = qs();
  const state = { q: p.get("q") || "", fl: p.get("fl") || "", src: p.get("src") || "" };
  el.innerHTML = `
    ${pageHead(t("n_berries"), t("berries_lead"), tr("Itens e mundo", "Items & world"), `<div class="count" id="count"></div>`)}
    <div class="filter-panel"><div class="filters">
      ${field(t("search"), searchInput("f-q", state.q, tr("Oran, Sitrus, cura…", "Oran, Sitrus, heal…")))}
      ${field(t("flavours"), `<select class="input" id="f-fl"><option value="">${t("all_f")}</option>${Object.keys(FLAVOR).map((k) => `<option value="${k}">${L(FLAVOR[k])}</option>`).join("")}</select>`)}
      ${field(tr("Como conseguir", "How to get"), `<select class="input" id="f-src"><option value="">${t("all_f")}</option><option value="wild">${tr("Arbustos naturais", "Wild bushes")}</option><option value="mut">${tr("Mutação", "Mutation")}</option><option value="nowild">${tr("Só baús/drops", "Chests/drops only")}</option></select>`)}
    </div></div>
    <div class="berry-grid" id="out"></div>`;
  const $ = (s) => el.querySelector(s);
  $("#f-fl").value = state.fl; $("#f-src").value = state.src;
  const rows = list.map((b) => ({ ...b, it: items[b.id] || {}, s: norm([b.name, b.en, b.desc, b.descEn].join(" ")) })).sort((a, b) => loc(a).localeCompare(loc(b)));
  const card = (b) => {
    const grove = berryGrove(ctx, b);
    const mut = b.it.mut || [];
    const fl = Object.entries(b.flavours || {}).filter(([, v]) => v).sort((x, y) => y[1] - x[1]);
    const how = [
      ...grove.map((g) => `<li>${ic("leaf")}<span>${g}</span></li>`),
      ...mut.map(([x, y]) => `<li>${ic("dna")}<span>${tr("Mutação", "Mutation")}: ${itemName(ctx, x)} + ${itemName(ctx, y)}</span></li>`),
      b.it.drop ? `<li>${ic("dex")}<span>${tr(`Drop de ${b.it.drop.length} Pokémon`, `Dropped by ${b.it.drop.length} Pokémon`)}</span></li>` : "",
      b.it.loot ? `<li>${ic("chest")}<span>${tr("Baús e recompensas", "Chests & rewards")} (${b.it.loot.length})</span></li>` : "",
    ].filter(Boolean);
    return `<div class="berry-card">
      <a class="bc-head" href="#/item/${esc(b.id)}"><span class="bc-ico">${itemImg(b.id, b.it, "lg")}</span><div><b>${esc(loc(b))}</b><small class="muted">${esc(EN ? b.name : b.en || "")}</small></div>${ic("right", "bc-go")}</a>
      <p class="bc-desc">${esc(loc(b, "desc"))}</p>
      ${fl.length ? `<div class="flavours">${fl.map(([k, v]) => `<span style="--fc:${FLAVOR[k]?.[2] || "var(--muted)"};--fw:${Math.min(100, v * 2.5)}%"><i></i>${FLAVOR[k] ? L(FLAVOR[k]) : k} <b>${v}</b></span>`).join("")}</div>` : ""}
      <div class="bc-stats"><span>${ic("berry")} ${t("yield")} <b>${range(b.yield)}</b></span><span>${ic("clock")} ${t("growth")} <b>${range(b.growth)}</b></span>${(b.mulch || []).length ? `<span>${ic("leaf")} ${(b.mulch || []).map((m) => (MULCH[m] ? L(MULCH[m]) : prettyId(m))).join(", ")}</span>` : ""}</div>
      <div class="bc-where"><small>${ic("pin")} ${tr("Onde encontrar", "Where to find")}</small><ul class="src-list sm">${how.join("") || `<li>${ic("info")}<span class="muted">—</span></li>`}</ul></div>
    </div>`;
  };
  const apply = () => {
    const n = norm(state.q);
    const f = rows.filter((b) => (!n || b.s.includes(n)) && (!state.fl || b.flavours?.[state.fl])
      && (!state.src || (state.src === "wild" ? (b.spawn || []).length : state.src === "mut" ? (b.it.mut || []).length : !(b.spawn || []).length)));
    if (state.fl) f.sort((a, b) => (b.flavours?.[state.fl] || 0) - (a.flavours?.[state.fl] || 0));
    $("#count").innerHTML = `<b>${f.length}</b> ${t("n_berries").toLowerCase()}`;
    $("#out").innerHTML = f.length ? f.map(card).join("") : emptyBox(t("no_more_info"), "berry");
    setQs({ q: state.q, fl: state.fl, src: state.src });
  };
  $("#f-q").addEventListener("input", debounce((e) => { state.q = e.target.value; apply(); }, 120));
  for (const k of ["fl", "src"]) $(`#f-${k}`).addEventListener("change", (e) => { state[k] = e.target.value; apply(); });
  apply();
}

export async function fossils(el) {
  const [list, dex, items] = await Promise.all([load("fossils"), dexById(), getItems()]);
  el.innerHTML = `
    ${pageHead(t("n_fossils"), t("fossils_lead"), tr("Itens e mundo", "Items & world"))}
    <div class="dex">${list.filter((f) => dex[f.result]).sort((a, b) => dex[a.result].num - dex[b.result].num).map((f) => {
      const d = dex[f.result];
      return `<div class="mon" style="--tc:var(--t-${d.types[0]})"><span class="num">${dexNum(d.num)}</span><a href="#/pokemon/${f.result}">${monImg(d, "", d.name)}</a><a class="name" href="#/pokemon/${f.result}">${esc(d.name)}</a><span class="types">${typesPlain(d.types)}</span>
        <small class="muted fossil-items">${f.fossils.map((x) => { const id = x.replace(/^cobblemon:/, ""); return itemName({ items }, id); }).join(" + ")}</small></div>`;
    }).join("")}</div>`;
}

export async function natures(el) {
  const misc = await getMisc();
  const short = { atk: "attack", def: "defence", spa: "special_attack", spd: "special_defence", spe: "speed" };
  el.innerHTML = `
    ${pageHead(t("n_natures"), t("natures_lead"), tr("Batalha", "Battle"))}
    <div class="table-wrap"><table><thead><tr><th>${t("nature")}</th><th>${t("other_lang")}</th><th>${t("raises")}</th><th>${t("lowers")}</th></tr></thead><tbody>
    ${misc.natures.sort((a, b) => loc(a).localeCompare(loc(b))).map((n) => `<tr><td><b>${esc(loc(n))}</b></td><td><small class="muted">${esc(EN ? n.name : n.en)}</small></td>
      <td>${n.plus ? `<span class="chip green">▲ ${statName(short[n.plus])}</span>` : `<span class="muted">${t("neutral")}</span>`}</td>
      <td>${n.minus ? `<span class="chip red">▼ ${statName(short[n.minus])}</span>` : `<span class="muted">${t("neutral")}</span>`}</td></tr>`).join("")}
    </tbody></table></div>`;
}
