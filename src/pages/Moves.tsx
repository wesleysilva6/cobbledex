import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getMoves, getLearners, dexById, useAsync, type Any } from "../lib/data";
import { t, tr, loc, EN } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { MonImg, TypeChip, Types, TYPES, typeName, CatChip, CAT_KEYS, catName, norm, useQs, useDebounced, useSort, PageHead, Field, SearchInput, Switch, Crumbs, EmptyBox, Select, PageLoading, ErrorBox } from "../lib/ui";

const TARGET: Record<string, [string, string]> = {
  normal: ["Um alvo adjacente", "One adjacent target"], self: ["O próprio usuário", "The user"], allAdjacentFoes: ["Todos os oponentes adjacentes", "All adjacent foes"],
  allAdjacent: ["Todos os adjacentes", "All adjacent"], any: ["Qualquer alvo", "Any target"], adjacentAlly: ["Um aliado adjacente", "One adjacent ally"],
  adjacentAllyOrSelf: ["Usuário ou aliado", "User or ally"], adjacentFoe: ["Um oponente adjacente", "One adjacent foe"], allies: ["Aliados", "Allies"],
  allySide: ["Lado aliado", "Ally side"], foeSide: ["Lado oponente", "Foe side"], all: ["Campo inteiro", "Whole field"], randomNormal: ["Oponente aleatório", "Random foe"],
  scripted: ["Variável", "Varies"], allyTeam: ["Equipe aliada", "Ally team"],
};
export const other = (o: Any) => (EN ? (o.name !== o.en ? o.name : "") : o.en !== o.name ? o.en : "");

export default function Moves() {
  const { data, error } = useAsync(() => getMoves());
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  return <MovesView all={data} />;
}

function MovesView({ all }: { all: Record<string, Any> }) {
  const qs = useQs();
  const [q, setQ] = useState(qs.get("q"));
  const [type, setType] = useState(qs.get("type"));
  const [cat, setCat] = useState(qs.get("cat"));
  const [showAll, setAll] = useState(qs.get("all") === "1");
  const dq = useDebounced(q, 120);
  const rows = useMemo(() => Object.entries(all).map(([id, m]) => ({ id, ...m, nm: loc(m), accN: typeof m.acc === "number" ? m.acc : 101, s: norm(m.name + " " + m.en) })), [all]);
  const filtered = useMemo(() => { const n = norm(dq); return rows.filter((m) => (showAll || m.n > 0) && (!n || m.s.includes(n)) && (!type || m.type === type) && (!cat || m.cat === cat)); }, [rows, dq, type, cat, showAll]);
  const { sorted, th } = useSort(filtered, { key: "nm" });
  useEffect(() => { qs.set({ q: dq, type, cat, all: showAll && 1 }); }, [dq, type, cat, showAll]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <PageHead title={t("n_moves")} eyebrow={tr("Batalha", "Battle")} right={<div className="count"><b>{filtered.length}</b> {t("moves_n")}</div>} />
      <div className="filter-panel">
        <div className="filters">
          <Field label={t("search")}><SearchInput value={q} onChange={setQ} ph={t("name_pt_en")} /></Field>
          <Field label={t("type")}><Select value={type} onChange={setType} options={[{ value: "", label: t("all") }, ...TYPES.map((tp) => ({ value: tp, label: typeName(tp), color: `var(--t-${tp})` }))]} /></Field>
          <Field label={t("category")}><Select value={cat} onChange={setCat} options={[{ value: "", label: t("all_f") }, ...CAT_KEYS.map((k) => ({ value: k, label: catName(k) }))]} /></Field>
        </div>
        <div className="row"><Switch label={t("show_unused_moves")} checked={showAll} onChange={setAll} /></div>
      </div>
      <div className="table-wrap"><table>
        <thead><tr>{th("nm", t("move"))}{th("type", t("type"))}{th("cat", t("category"))}{th("pow", t("power"), { desc: true, className: "num" })}{th("accN", t("accuracy"), { desc: true, className: "num" })}{th("pp", "PP", { desc: true, className: "num" })}{th("n", t("learners"), { desc: true, className: "num" })}<th>{t("description")}</th></tr></thead>
        <tbody>{sorted.map((m) => (
          <tr key={m.id}>
            <td><Link to={`/move/${m.id}`}><b>{m.nm}</b></Link>{other(m) && <><br /><small className="muted">{other(m)}</small></>}</td>
            <td>{m.type && <TypeChip tp={m.type} />}</td><td><CatChip c={m.cat} /></td>
            <td className="num">{m.pow ?? "—"}</td><td className="num">{m.acc === true ? "∞" : m.acc ?? "—"}</td><td className="num">{m.pp ?? "—"}</td><td className="num">{m.n}</td>
            <td><small className="muted">{loc(m, "desc")}</small></td>
          </tr>
        ))}</tbody>
      </table></div>
    </>
  );
}

const HOW: Record<string, [string, string]> = { tm: ["TM", "TM"], egg: ["Ovo", "Egg"], tutor: ["Tutor", "Tutor"], legacy: ["Legado", "Legacy"], special: ["Especial", "Special"], evolution: ["Ao evoluir", "On evolution"], form_change: ["Troca de forma", "Form change"] };
const howText = (h: string) => h.split(",").map((x) => (x.startsWith("lv") ? `${t("lv")} ${x.slice(2)}` : HOW[x] ? HOW[x][EN ? 1 : 0] : x)).join(", ");

export function MoveDetail() {
  const { id = "" } = useParams();
  const { data, error } = useAsync(() => Promise.all([getMoves(), getLearners(), dexById()]), [id]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const [all, learners, dex] = data;
  const m = all[id];
  if (!m) return <ErrorBox error={new Error(tr("Golpe não encontrado.", "Move not found."))} />;
  const list: [string, string][] = (learners[id] || []).filter(([sid]: [string]) => dex[sid]).sort((a: [string], b: [string]) => dex[a[0]].num - dex[b[0]].num);
  const Stat = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="fact"><div className="k">{k}</div><div className="v" style={{ font: "700 1.4rem var(--mono)" }}>{v}</div></div>;
  return (
    <>
      <Crumbs items={[[t("n_moves"), "/moves"], [loc(m)]]} />
      <header className="page-head"><div>
        <div className="eyebrow">{t("k_move")}</div>
        <h1>{loc(m)} {other(m) && <small className="muted" style={{ fontSize: ".5em" }}>{other(m)}</small>}</h1>
        <div className="row" style={{ marginTop: 10 }}>{m.type && <TypeChip tp={m.type} />} <CatChip c={m.cat} /> {m.contact && <span className="chip">{t("contact")}</span>} {m.past && <span className="chip warn">{m.past}</span>}</div>
      </div></header>
      <div className="grid cols-2">
        <div className="card">
          <div className="facts"><Stat k={t("power")} v={m.pow ?? "—"} /><Stat k={t("accuracy")} v={m.acc === true ? "∞" : m.acc ?? "—"} /><Stat k="PP" v={m.pp ?? "—"} /><Stat k={t("priority")} v={m.pri ? (m.pri > 0 ? "+" : "") + m.pri : "0"} /></div>
          <p className="muted" style={{ margin: "14px 0 0" }}>{t("target")}: <b style={{ color: "var(--text)" }}>{TARGET[m.target]?.[EN ? 1 : 0] || m.target || "—"}</b></p>
        </div>
        <div className="card"><div className="card-title"><Ic n="info" /><h3>{t("description")}</h3></div><p style={{ margin: 0 }}>{loc(m, "desc") || t("no_desc")}</p></div>
      </div>
      <section className="section">
        <div className="card-title"><h2>{t("who_learns")}</h2><span className="spacer" /><span className="count"><b>{list.length}</b> Pokémon</span></div>
        {list.length ? (
          <div className="table-wrap"><table><thead><tr><th>Pokémon</th><th>{t("types")}</th><th>{t("how")}</th></tr></thead><tbody>
            {list.map(([sid, how]) => <tr key={sid}><td><Link className="mon-cell" to={`/pokemon/${sid}`}><MonImg p={dex[sid]} />{dex[sid].name}</Link></td><td><Types list={dex[sid].types} link={false} /></td><td>{howText(how)}</td></tr>)}
          </tbody></table></div>
        ) : <EmptyBox icon="sword">{t("nobody_learns")}</EmptyBox>}
      </section>
    </>
  );
}
