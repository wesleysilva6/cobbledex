import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSpawns, getBiomes, getItems, getMoves, dexById, structById, useAsync, type Any, type Ctx } from "../lib/data";
import { t, tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { bucketName, BUCKET_KEYS, norm, useQs, useDebounced, Paged, PageHead, Field, SearchInput, Switch, EmptyBox, Select, PageLoading, ErrorBox, type Opt } from "../lib/ui";
import { spawnMatchesBiome, biomeName, timeText, POS, SpawnCard } from "../lib/format";

const BUCKET_ORDER: Record<string, number> = { common: 0, uncommon: 1, rare: 2, "ultra-rare": 3, boss: 4 };
const TIMES = ["day", "night", "dawn", "dusk", "twilight"];
const QUICK = ["plains", "forest", "desert", "jungle", "ocean", "cherry_grove", "swamp", "snowy_taiga", "dripstone_caves", "nether_wastes"];

export default function Spawns() {
  const { data, error } = useAsync(async () => {
    const [all, biomes, items, moves, dex, structures] = await Promise.all([getSpawns(), getBiomes(), getItems(), getMoves(), dexById(), structById().catch(() => ({}))]);
    return { all, ctx: { dex, items, moves, biomes, structures } as Ctx };
  });
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  return <SpawnsView all={data.all} ctx={data.ctx} />;
}

function SpawnsView({ all, ctx }: { all: Any[]; ctx: Ctx }) {
  const qs = useQs();
  const dex = ctx.dex!, biomes = ctx.biomes;
  const [biome, setBiome] = useState(qs.get("biome"));
  const [b, setB] = useState(qs.get("b"));
  const [time, setTime] = useState(qs.get("time"));
  const [pos, setPos] = useState(qs.get("pos"));
  const [rain, setRain] = useState(qs.get("rain"));
  const [q, setQ] = useState(qs.get("q"));
  const [special, setSpecial] = useState(qs.get("special") === "1");
  const dq = useDebounced(q, 150);
  // links de bioma (chips) com a página aberta
  const urlBiome = qs.get("biome");
  useEffect(() => setBiome(urlBiome), [urlBiome]);

  const biomeOpts = useMemo(() => {
    const usedTags = new Set(all.flatMap((s) => s.bio || []).filter((x: string) => x.startsWith("#")));
    const byLabel = (x: Opt, y: Opt) => x.label.localeCompare(y.label);
    const mc = biomes.all.map((id: string) => ({ value: `minecraft:${id}`, label: biomeName(ctx, "minecraft:" + id), group: t("mc_biomes") })).sort(byLabel);
    const extra = (biomes.extra || []).filter((x: string) => !/raid_den/.test(x)).map((id: string) => ({ value: id, label: `${biomeName(ctx, id)} · ${id.split(":")[0]}`, group: t("extra_biomes") })).sort(byLabel);
    const tags = Object.keys(biomes.tags).filter((id) => usedTags.has("#" + id)).map((id) => ({ value: "#" + id, label: biomeName(ctx, "#" + id), group: t("tag_biomes") })).sort(byLabel);
    return [{ value: "", label: `— ${t("pick_biome")} —` }, ...mc, ...extra, ...tags] as Opt[];
  }, [all, biomes, ctx]);
  const opts = biome && !biomeOpts.some((o) => o.value === biome) ? [{ value: biome, label: biomeName(ctx, biome) }, ...biomeOpts] : biomeOpts;

  useEffect(() => { qs.set({ biome, b, time, pos, q: dq, rain, special: special && 1 }); }, [biome, b, time, pos, dq, rain, special]); // eslint-disable-line react-hooks/exhaustive-deps

  const result = useMemo(() => {
    if (!biome && !dq) return null;
    const n = norm(dq);
    const isSpecial = (s: Any) => s.snack || s.lure || s.str?.length || s.bait || s.rod;
    const list = all.filter((s) => {
      if (!dex[s.p]?.impl) return false;
      if (!special && isSpecial(s)) return false;
      if (b && s.b !== b) return false;
      if (time && s.time && s.time !== time) return false;
      if (pos && s.pos !== pos) return false;
      if (rain === "clear" && s.rain === true) return false;
      if (rain === "rain" && s.rain === false) return false;
      if (n && !norm(dex[s.p].name).includes(n)) return false;
      return spawnMatchesBiome(ctx, s, biome) || (!biome && n);
    });
    const by = new Map<string, Any[]>();
    for (const s of list) { if (!by.has(s.p)) by.set(s.p, []); by.get(s.p)!.push(s); }
    const groups = [...by.entries()].map(([id, ss]) => ({ id, ss, best: Math.min(...ss.map((s) => BUCKET_ORDER[s.b] ?? 9)) }))
      .sort((x, y) => x.best - y.best || dex[x.id].num - dex[y.id].num);
    return { list, groups };
  }, [all, ctx, dex, biome, b, time, pos, rain, dq, special]);

  const clear = () => { setBiome(""); setB(""); setTime(""); setPos(""); setRain(""); setQ(""); setSpecial(false); };
  return (
    <>
      <PageHead title={t("n_spawns")} lead={t("spawns_lead")} eyebrow={tr("Mundo", "World")}
        right={<div className="count">{result && <><b>{result.groups.length}</b> Pokémon · <b>{result.list.length}</b> {t("rules")}</>}</div>} />
      <div className="filter-panel">
        <div className="filters">
          <Field label={t("biome")}><Select value={biome} onChange={setBiome} options={opts} /></Field>
          <Field label={t("rarity")}><Select value={b} onChange={setB} options={[{ value: "", label: t("all_f") }, ...BUCKET_KEYS.map((k) => ({ value: k, label: bucketName(k) }))]} /></Field>
          <Field label={t("time")}><Select value={time} onChange={setTime} options={[{ value: "", label: t("any") }, ...TIMES.map((x) => ({ value: x, label: timeText(x) }))]} /></Field>
          <Field label={t("place")}><Select value={pos} onChange={setPos} options={[{ value: "", label: t("all") }, ...Object.entries(POS).map(([k, v]) => ({ value: k, label: v }))]} /></Field>
          <Field label={t("weather")}><Select value={rain} onChange={setRain} options={[{ value: "", label: t("any") }, { value: "clear", label: t("clear_w") }, { value: "rain", label: t("raining") }]} /></Field>
          <Field label="Pokémon"><SearchInput value={q} onChange={setQ} ph={t("filter_name")} /></Field>
        </div>
        <div className="row"><Switch label={t("incl_special")} checked={special} onChange={setSpecial} /><span className="spacer" /><button className="btn ghost sm" onClick={clear}><Ic n="x" /> {t("clear")}</button></div>
      </div>
      {!result ? (
        <EmptyBox icon="map">
          {t("pick_biome_hint")}
          <div className="chips" style={{ justifyContent: "center", marginTop: 16 }}>
            {QUICK.map((x) => <Link key={x} className="chip" to={`/spawns?biome=minecraft:${x}`}><Ic n="pin" />{biomeName(ctx, "minecraft:" + x)}</Link>)}
          </div>
        </EmptyBox>
      ) : !result.groups.length ? (
        <EmptyBox icon="map">{t("nothing_here")} {special ? "" : t("try_special")}</EmptyBox>
      ) : (
        <Paged items={result.groups} pageSize={60} wrap={(c) => <div className="spawn-list">{c}</div>} render={(g) => <SpawnCard key={g.id} ctx={ctx} d={dex[g.id]} rules={g.ss} />} />
      )}
    </>
  );
}
