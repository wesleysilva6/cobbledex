import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getMeta, getDex, getPokemon, useAsync, type Mon } from "../lib/data";
import { t, num } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { MonImg, Types, dexNum, tcVar, cssVars, PageLoading, ErrorBox } from "../lib/ui";
import { SearchBox } from "../components/SearchBox";
import { useViewer } from "../components/useViewer";
import { useCollection, toggle } from "../lib/collection";

const FEATURED = ["charizard", "lucario", "gengar", "rayquaza", "garchomp", "greninja", "dragonite", "mewtwo", "umbreon", "sylveon", "tyranitar", "gardevoir", "lugia", "metagross", "zoroark", "decidueye", "togekiss", "salamence", "absol", "blaziken"];
const TILES: [string, string, string, string, string][] = [
  ["pokedex", "dex", "n_dex", "tile_dex", "#ff5a4e"], ["spawns", "map", "n_spawns", "tile_spawns", "#3fd0b2"],
  ["structures", "castle", "n_structures", "tile_st", "#f7c548"], ["moves", "sword", "n_moves", "tile_moves", "#ff8a4c"],
  ["items", "bag", "n_items", "tile_items", "#9b7bff"], ["types", "flame", "n_types", "tile_types", "#ff5ab4"],
  ["tournaments", "trophy", "n_tournaments", "tile_tournaments", "#ffc53d"], ["ranking", "medal", "n_ranking", "tile_ranking", "#7bd96b"],
];

export const MonCard = ({ p, extra }: { p: Mon; extra?: React.ReactNode }) => (
  <Link className={`mon${p.impl ? "" : " off"}`} to={`/pokemon/${p.id}`} style={tcVar(p.types[0])} title={p.impl ? undefined : t("not_impl")}>
    <span className="num">{dexNum(p.num)}</span>
    {!p.impl && <span className="flag"><Ic n="warn" /></span>}
    <MonImg p={p} alt={p.name} />
    <span className="name">{p.name}</span>
    <span className="types"><Types list={p.types} link={false} /></span>
    <CollectionMarks id={p.id} />
    {extra}
  </Link>
);

/** Selos de favorito / capturado no canto do card. */
function CollectionMarks({ id }: { id: string }) {
  const { fav, caught } = useCollection();
  if (!fav.has(id) && !caught.has(id)) return null;
  return <span className="col-marks">{fav.has(id) && <i className="cm-fav" title={t("col_fav")}><Ic n="star" /></i>}{caught.has(id) && <i className="cm-caught" title={t("col_caught")}><Ic n="check" /></i>}</span>;
}

/** Botões "Favorito" e "Capturado" (página do Pokémon e tabela da Pokédex). */
export function CollectionButtons({ id, compact = false }: { id: string; compact?: boolean }) {
  const { fav, caught } = useCollection();
  return <span className={`col-btns${compact ? " compact" : ""}`}>
    <button type="button" className={`pill-btn col-fav${fav.has(id) ? " on" : ""}`} aria-pressed={fav.has(id)} onClick={() => toggle("fav", id)} title={t("col_fav")}><Ic n="star" />{!compact && <> {t("col_fav")}</>}</button>
    <button type="button" className={`pill-btn col-caught${caught.has(id) ? " on" : ""}`} aria-pressed={caught.has(id)} onClick={() => toggle("caught", id)} title={t("col_caught")}><Ic n="check" />{!compact && <> {caught.has(id) ? t("col_caught") : t("col_catch")}</>}</button>
  </span>;
}

export default function Home() {
  const { data, error } = useAsync(() => Promise.all([getMeta(), getDex()]));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  return <HomeView meta={data[0]} dex={data[1]} />;
}

function HomeView({ meta, dex }: { meta: Awaited<ReturnType<typeof getMeta>>; dex: Mon[] }) {
  const impl = useMemo(() => dex.filter((p) => p.impl && p.icon), [dex]);
  const byId = useMemo(() => Object.fromEntries(dex.map((p) => [p.id, p])), [dex]);
  const featured = useMemo(() => FEATURED.filter((id) => byId[id]?.icon), [byId]);
  const [heroId, setHeroId] = useState(() => featured[Math.floor(Math.random() * featured.length)] || impl[0]?.id);
  const randomSet = () => Array.from({ length: 12 }, () => impl[Math.floor(Math.random() * impl.length)]);
  const [rand, setRand] = useState(randomSet);
  const [still, setStill] = useState(true);
  const stage = useRef<HTMLDivElement>(null);
  const { viewer, failed } = useViewer(stage, { autoRotate: true });
  const c = meta.counts || {};
  const packName = meta.kind === "modrinth" ? meta.packName : "Cobblemon";
  const hero = byId[heroId];

  useEffect(() => {
    if (!viewer) return;
    let alive = true;
    getPokemon(heroId).then(async (p) => {
      if (alive && p?.look?.[0]) { await viewer.show(p.look[0]); if (alive) setStill(false); }
    }).catch(() => {});
    return () => { alive = false; };
  }, [viewer, heroId]);

  const next = () => {
    const pool = featured.length > 1 ? featured.filter((x) => x !== heroId) : impl.map((p) => p.id);
    setHeroId(pool[Math.floor(Math.random() * pool.length)]);
  };

  return (
    <>
      <section className="home-hero">
        <div>
          <div className="eyebrow">{packName} {meta.packVersion || ""} · Cobblemon {meta.cobblemonVersion || meta.ref || ""}</div>
          <h1>{t("home_title_1")} <span className="grad">{packName}</span> {t("home_title_2")}</h1>
          <p className="lead">{t("home_lead")}</p>
          <SearchBox big id="homeq" />
          <div className="stats-strip">
            <div className="stat-pill"><b>{num(c.implemented)}</b><span>{t("implemented")}</span></div>
            <div className="stat-pill"><b>{num(c.spawns)}</b><span>{t("spawn_rules")}</span></div>
            <div className="stat-pill"><b>{num(c.structures)}</b><span>{t("structures_lbl")}</span></div>
            <div className="stat-pill"><b>{num(c.moves)}</b><span>{t("moves_n")}</span></div>
          </div>
        </div>
        <div>
          <div className="stage" ref={stage} style={tcVar(hero?.types[0] || "normal")}>
            <span className="hint"><Ic n="rotate" /> {t("drag_rotate")}</span>
            <img className="still" src={`/img/icons/${heroId}.png`} alt="" hidden={!still && !failed} />
            <div className="stage-tools">
              <Link className="pill-btn" to={`/pokemon/${heroId}`}>{hero?.name || ""} <Ic n="arrow" /></Link>
              <span className="spacer" />
              <button className="pill-btn" title={t("shuffle")} onClick={next}><Ic n="sparkles" /> {t("shuffle")}</button>
            </div>
          </div>
        </div>
      </section>

      <div className="tiles">
        {TILES.map(([r, icon, n, d, col]) => (
          <Link key={r} className="tile" to={`/${r}`} style={cssVars({ "--cc": col })}><div className="ico"><Ic n={icon} /></div><h3>{t(n)}</h3><p>{t(d)}</p></Link>
        ))}
      </div>

      <section className="section">
        <div className="card-title"><h2>{t("random_mon")}</h2><span className="spacer" /><button className="btn sm" onClick={() => setRand(randomSet())}><Ic n="sparkles" /> {t("shuffle")}</button></div>
        <div className="dex">{rand.map((p, i) => <MonCard key={i + p.id} p={p} />)}</div>
      </section>
    </>
  );
}
