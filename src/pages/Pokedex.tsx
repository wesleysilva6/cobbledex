import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getDex, getAbilities, useAsync, type Mon, type Any } from "../lib/data";
import { t, loc } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { MonImg, Types, TYPES, typeName, labelName, bucketName, BUCKET_KEYS, STAT_SHORT, norm, useQs, useDebounced, Paged, PageHead, Field, SearchInput, Switch, EmptyBox, Select, PageLoading, ErrorBox } from "../lib/ui";
import { MonCard } from "./Home";

const tot = (p: Mon) => (p.st || []).reduce((a: number, b: number) => a + b, 0);
type SortFn = (a: Mon, b: Mon) => number;
const SORTS = (): Record<string, [string, SortFn]> => ({
  num: [t("dex_num"), (a, b) => a.num - b.num],
  name: [t("name"), (a, b) => a.name.localeCompare(b.name)],
  total: [t("total_stats"), (a, b) => tot(b) - tot(a)],
  ...Object.fromEntries(STAT_SHORT.map((n, i) => [`s${i}`, [n, (a: Mon, b: Mon) => (b.st?.[i] || 0) - (a.st?.[i] || 0)]])),
});

export default function Pokedex() {
  const { data, error } = useAsync(() => Promise.all([getDex(), getAbilities()]));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  return <DexView dex={data[0]} abilities={data[1]} />;
}

const KEYS = ["q", "type", "type2", "gen", "label", "rare", "ab", "all", "spawn", "sort", "mode"] as const;
type State = Record<(typeof KEYS)[number], string>;

function DexView({ dex, abilities }: { dex: Mon[]; abilities: Record<string, Any> }) {
  const sorts = useMemo(SORTS, []);
  const qs = useQs();
  const [s, setS] = useState<State>(() => Object.fromEntries(KEYS.map((k) => [k, qs.get(k)])) as State);
  // a busca do topo pode mudar ?q= com a página aberta
  const urlQ = qs.get("q");
  const written = useRef(urlQ);
  useEffect(() => { if (urlQ !== written.current) { written.current = urlQ; setS((x) => ({ ...x, q: urlQ })); } }, [urlQ]);
  const upd = (k: keyof State, v: string | boolean) => setS((x) => ({ ...x, [k]: typeof v === "boolean" ? (v ? "1" : "") : v }));
  const dq = useDebounced(s.q, 120);
  const sort = s.sort || "num", mode = s.mode || "grid";

  const labels = useMemo(() => [...new Set(dex.flatMap((d) => d.labels || []))].filter(labelName).sort((a, b) => labelName(a)!.localeCompare(labelName(b)!)), [dex]);
  const abList = useMemo(() => Object.entries(abilities).filter(([, a]) => a.holders).map(([id, a]) => ({ value: id, label: loc(a) })).sort((a, b) => a.label.localeCompare(b.label)), [abilities]);
  const typeOpts = TYPES.map((tp) => ({ value: tp, label: typeName(tp), color: `var(--t-${tp})` }));

  const list = useMemo(() => {
    const n = norm(dq.trim());
    const num = /^#?\d+$/.test(n) ? parseInt(n.replace("#", "")) : null;
    const out = dex.filter((d) => {
      if (!s.all && !d.impl) return false;
      if (s.spawn && !d.sp) return false;
      if (num != null ? d.num !== num : n && !norm(d.name + " " + d.id).includes(n)) return false;
      if (s.type && !d.types.includes(s.type)) return false;
      if (s.type2 === "none" && d.types.length > 1) return false;
      if (s.type2 && s.type2 !== "none" && !d.types.includes(s.type2)) return false;
      if (s.gen && d.gen !== +s.gen) return false;
      if (s.label && !(d.labels || []).includes(s.label)) return false;
      if (s.rare && !(d.rare || []).includes(s.rare)) return false;
      if (s.ab && !(d.ab || []).includes(s.ab)) return false;
      return true;
    });
    return out.sort(sorts[sort]?.[1] || sorts.num[1]);
  }, [dex, dq, s.all, s.spawn, s.type, s.type2, s.gen, s.label, s.rare, s.ab, sort, sorts]);

  useEffect(() => {
    written.current = dq;
    qs.set({ ...s, q: dq, sort: sort !== "num" ? sort : "", mode: mode !== "grid" ? mode : "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dq, s.type, s.type2, s.gen, s.label, s.rare, s.ab, s.all, s.spawn, sort, mode]);

  const showStat = sort === "total" || sort.startsWith("s");
  return (
    <>
      <PageHead title={t("n_dex")} eyebrow="Cobblemon" right={<div className="count"><b>{list.length}</b> Pokémon</div>} />
      <div className="filter-panel">
        <div className="filters">
          <Field label={t("nm_or_num")}><SearchInput value={s.q} onChange={(v) => upd("q", v)} ph="Pikachu, 25…" /></Field>
          <Field label={t("type")}><Select value={s.type} onChange={(v) => upd("type", v)} options={[{ value: "", label: t("all") }, ...typeOpts]} /></Field>
          <Field label={t("type2")}><Select value={s.type2} onChange={(v) => upd("type2", v)} options={[{ value: "", label: t("any") }, { value: "none", label: t("single_type") }, ...typeOpts]} /></Field>
          <Field label={t("gen")}><Select value={s.gen} onChange={(v) => upd("gen", v)} options={[{ value: "", label: t("all_f") }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => ({ value: String(g), label: `${t("gen_n")} ${g}` }))]} /></Field>
          <Field label={t("category")}><Select value={s.label} onChange={(v) => upd("label", v)} options={[{ value: "", label: t("all_f") }, ...labels.map((l) => ({ value: l, label: labelName(l)! }))]} /></Field>
          <Field label={t("spawn_rarity")}><Select value={s.rare} onChange={(v) => upd("rare", v)} options={[{ value: "", label: t("any") }, ...BUCKET_KEYS.filter((k) => k !== "boss").map((k) => ({ value: k, label: bucketName(k) }))]} /></Field>
          <Field label={t("ability")}><Select value={s.ab} onChange={(v) => upd("ab", v)} options={[{ value: "", label: t("any") }, ...abList]} /></Field>
          <Field label={t("sort_by")}><Select value={sort} onChange={(v) => upd("sort", v)} options={Object.entries(sorts).map(([k, [n]]) => ({ value: k, label: n }))} /></Field>
        </div>
        <div className="row">
          <Switch label={t("show_unimpl")} checked={!!s.all} onChange={(v) => upd("all", v)} />
          <Switch label={t("only_spawning")} checked={!!s.spawn} onChange={(v) => upd("spawn", v)} />
          <span className="spacer" />
          <div className="seg">
            <button className={mode === "grid" ? "on" : ""} onClick={() => upd("mode", "grid")}><Ic n="grid" /> {t("cards")}</button>
            <button className={mode === "table" ? "on" : ""} onClick={() => upd("mode", "table")}><Ic n="list" /> {t("table")}</button>
          </div>
          <Link className="btn ghost sm" to="/pokedex" onClick={() => setS(Object.fromEntries(KEYS.map((k) => [k, ""])) as State)}><Ic n="x" /> {t("clear")}</Link>
        </div>
      </div>
      {!list.length ? <EmptyBox>{t("no_mon")}</EmptyBox> : mode === "table" ? (
        <Paged items={list} pageSize={150}
          wrap={(rows) => <div className="table-wrap"><table><thead><tr><th className="num">#</th><th>Pokémon</th><th>{t("types")}</th>{STAT_SHORT.map((x) => <th key={x} className="num">{x}</th>)}<th className="num">{t("total")}</th></tr></thead><tbody>{rows}</tbody></table></div>}
          render={(d) => (
            <tr key={d.id}>
              <td className="num">{d.num}</td>
              <td><Link className="mon-cell" to={`/pokemon/${d.id}`}><MonImg p={d} />{d.name}</Link></td>
              <td><Types list={d.types} /></td>
              {(d.st || []).map((v: number, i: number) => <td key={i} className="num">{v}</td>)}
              <td className="num"><b>{tot(d)}</b></td>
            </tr>
          )} />
      ) : (
        <Paged items={list} pageSize={120} wrap={(cards) => <div className="dex">{cards}</div>}
          render={(d) => <MonCard key={d.id} p={d} extra={showStat ? <span className="bst">{sort === "total" ? tot(d) : d.st?.[+sort.slice(1)]}</span> : null} />} />
      )}
    </>
  );
}
