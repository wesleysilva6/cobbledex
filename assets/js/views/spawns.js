import { getSpawns, getBiomes, getItems, getMoves, dexById, structById } from "../data.js";
import { esc, monImg, typesPlain, bucket, bucketName, BUCKET_KEYS, norm, qs, setQs, debounce, paged, pageHead, field, searchInput, switchEl, emptyBox, syncSelect } from "../ui.js";
import { spawnChips, spawnMatchesBiome, biomeName, timeText, POS, posText, spawnCard } from "../format.js";
import { t, tr } from "../i18n.js";
import { ic } from "../icons.js";

const BUCKET_ORDER = { common: 0, uncommon: 1, rare: 2, "ultra-rare": 3, boss: 4 };
const TIMES = ["day", "night", "dawn", "dusk", "twilight"];
const QUICK = ["plains", "forest", "desert", "jungle", "ocean", "cherry_grove", "swamp", "snowy_taiga", "dripstone_caves", "nether_wastes"];

export default async function spawns(el) {
  const [all, biomes, items, moves, dex, structures] = await Promise.all([getSpawns(), getBiomes(), getItems(), getMoves(), dexById(), structById().catch(() => ({}))]);
  const ctx = { dex, items, moves, biomes, structures };
  const p = qs();
  const state = {
    biome: p.get("biome") || "", b: p.get("b") || "", time: p.get("time") || "", pos: p.get("pos") || "",
    q: p.get("q") || "", rain: p.get("rain") || "", special: p.get("special") === "1",
  };
  const usedTags = new Set(all.flatMap((s) => s.bio || []).filter((b) => b.startsWith("#")));
  const byName = (a, b) => a[1].localeCompare(b[1]);
  const tagOpts = Object.keys(biomes.tags).filter((id) => usedTags.has("#" + id)).map((id) => [id, biomeName(ctx, "#" + id)]).sort(byName);
  const biomeOpts = biomes.all.map((id) => [id, biomeName(ctx, "minecraft:" + id)]).sort(byName);
  const extraOpts = (biomes.extra || []).filter((b) => !/raid_den/.test(b)).map((id) => [id, biomeName(ctx, id)]).sort(byName);

  el.innerHTML = `
    ${pageHead(t("n_spawns"), t("spawns_lead"), tr("Mundo", "World"), `<div class="count" id="count"></div>`)}
    <div class="filter-panel">
      <div class="filters">
        ${field(t("biome"), `<select class="input" id="f-biome">
          <option value="">— ${t("pick_biome")} —</option>
          <optgroup label="${esc(t("mc_biomes"))}">${biomeOpts.map(([id, n]) => `<option value="minecraft:${id}">${esc(n)}</option>`).join("")}</optgroup>
          ${extraOpts.length ? `<optgroup label="${esc(t("extra_biomes"))}">${extraOpts.map(([id, n]) => `<option value="${esc(id)}">${esc(n)} · ${esc(id.split(":")[0])}</option>`).join("")}</optgroup>` : ""}
          <optgroup label="${esc(t("tag_biomes"))}">${tagOpts.map(([id, n]) => `<option value="#${id}">${esc(n)}</option>`).join("")}</optgroup>
        </select>`)}
        ${field(t("rarity"), `<select class="input" id="f-b"><option value="">${t("all_f")}</option>${BUCKET_KEYS.map((k) => `<option value="${k}">${bucketName(k)}</option>`).join("")}</select>`)}
        ${field(t("time"), `<select class="input" id="f-time"><option value="">${t("any")}</option>${TIMES.map((x) => `<option value="${x}">${timeText(x)}</option>`).join("")}</select>`)}
        ${field(t("place"), `<select class="input" id="f-pos"><option value="">${t("all")}</option>${Object.entries(POS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>`)}
        ${field(t("weather"), `<select class="input" id="f-rain"><option value="">${t("any")}</option><option value="clear">${t("clear_w")}</option><option value="rain">${t("raining")}</option></select>`)}
        ${field("Pokémon", searchInput("f-q", state.q, t("filter_name")))}
      </div>
      <div class="row">${switchEl("f-special", t("incl_special"), state.special)}<span class="spacer"></span><a class="btn ghost sm" href="#/spawns">${ic("x")} ${t("clear")}</a></div>
    </div>
    <div id="out"></div>`;

  const $ = (s) => el.querySelector(s);
  for (const k of ["biome", "b", "time", "pos", "rain"]) $(`#f-${k}`).value = state[k];
  if (state.biome && $("#f-biome").value !== state.biome) { // bioma vindo de link que não está na lista
    $("#f-biome").insertAdjacentHTML("afterbegin", `<option value="${esc(state.biome)}">${esc(biomeName(ctx, state.biome))}</option>`);
    $("#f-biome").value = state.biome;
  }

  let cleanup = () => {};
  const apply = () => {
    setQs({ biome: state.biome, b: state.b, time: state.time, pos: state.pos, q: state.q, rain: state.rain, special: state.special ? 1 : "" });
    cleanup(); cleanup = () => {};
    const out = $("#out");
    if (!state.biome && !state.q) {
      $("#count").textContent = "";
      out.innerHTML = emptyBox(`${t("pick_biome_hint")}<div class="chips" style="justify-content:center;margin-top:16px">${QUICK.map((b) => `<a class="chip" href="#/spawns?biome=minecraft:${b}">${ic("pin")}${esc(biomeName(ctx, "minecraft:" + b))}</a>`).join("")}</div>`, "map");
      return;
    }
    const n = norm(state.q);
    const special = (s) => s.snack || s.lure || s.str?.length || s.bait || s.rod;
    const list = all.filter((s) => {
      if (!dex[s.p]?.impl) return false;
      if (!state.special && special(s)) return false;
      if (state.b && s.b !== state.b) return false;
      if (state.time && s.time && s.time !== state.time) return false;
      if (state.pos && s.pos !== state.pos) return false;
      if (state.rain === "clear" && s.rain === true) return false;
      if (state.rain === "rain" && s.rain === false) return false;
      if (n && !norm(dex[s.p].name).includes(n)) return false;
      return spawnMatchesBiome(ctx, s, state.biome) || (!state.biome && n);
    });
    const by = new Map();
    for (const s of list) { if (!by.has(s.p)) by.set(s.p, []); by.get(s.p).push(s); }
    const groups = [...by.entries()].map(([id, ss]) => ({ id, ss, best: Math.min(...ss.map((s) => BUCKET_ORDER[s.b] ?? 9)) }))
      .sort((a, b) => a.best - b.best || dex[a.id].num - dex[b.id].num);
    $("#count").innerHTML = `<b>${groups.length}</b> Pokémon · <b>${list.length}</b> ${t("rules")}`;
    if (!groups.length) { out.innerHTML = emptyBox(`${t("nothing_here")} ${state.special ? "" : t("try_special")}`, "map"); return; }
    out.innerHTML = `<div class="spawn-list"></div>`;
    cleanup = paged(out.firstChild, groups, (g) => spawnCard(ctx, dex[g.id], g.ss), 60);
  };

  ["biome", "b", "time", "pos", "rain", "special"].forEach((k) => $(`#f-${k}`).addEventListener("change", (e) => { state[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value; apply(); }));
  $("#f-q").addEventListener("input", debounce((e) => { state.q = e.target.value; apply(); }, 150));
  apply();
}
