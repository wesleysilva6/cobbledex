// Busca global: Pokémon, estruturas, golpes, habilidades, itens (e treinadores da Arena).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getDex, getMoves, getAbilities, getItems, getStructures, type Mon } from "../lib/data";
import { t, loc, EN } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { MonImg, ItemImg, EmptyBox, norm, dexNum, useDebounced } from "../lib/ui";

type Entry = { k: string; label: string; sub: string; href: string; n: string; w: number; num?: number; icon?: string; img?: ReactNode; mon?: Mon };

let index: Promise<Entry[]> | null = null;
function buildIndex() {
  return (index ||= Promise.all([getDex(), getMoves(), getAbilities(), getItems(), getStructures().catch(() => [])]).then(([dex, moves, abilities, items, structures]) => {
    const other = (o: { name: string; en?: string }) => (EN ? (o.name !== o.en ? o.name : "") : o.en && o.en !== o.name ? o.en : "");
    return [
      ...dex.map((p) => ({ k: "k_pokemon", label: p.name, sub: dexNum(p.num), href: `/pokemon/${p.id}`, n: norm(p.name + " " + p.id), num: p.num, w: p.impl ? 0 : 1, mon: p })),
      ...structures.map((s) => ({ k: "k_structure", icon: "castle", label: loc(s), sub: s.ns, href: `/structure/${encodeURIComponent(s.id)}`, n: norm(s.name + " " + (s.en || "") + " " + s.id), w: 2 })),
      ...Object.entries(moves).filter(([, m]) => m.n > 0).map(([id, m]) => ({ k: "k_move", icon: "sword", label: loc(m), sub: other(m), href: `/move/${id}`, n: norm(m.name + " " + m.en), w: 3 })),
      ...Object.entries(abilities).filter(([, a]) => a.holders).map(([id, a]) => ({ k: "k_ability", icon: "spark", label: loc(a), sub: other(a), href: `/ability/${id}`, n: norm(a.name + " " + a.en), w: 4 })),
      ...Object.entries(items).filter(([, i]) => !i.mc).map(([id, i]) => ({ k: "k_item", icon: "bag", img: i.img ? <ItemImg k={id} it={i} /> : undefined, label: loc(i), sub: other(i), href: `/item/${id}`, n: norm(i.name + " " + (i.en || "") + " " + id), w: 5 })),
    ] as Entry[];
  }));
}

export async function search(q: string, limit = 12) {
  const idx = await buildIndex();
  const n = norm(q.trim());
  if (!n) return [];
  const num = /^#?\d+$/.test(n) ? parseInt(n.replace("#", "")) : null;
  const res: [number, Entry][] = [];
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

/** Campo de busca com sugestões. `big` = versão grande da página inicial. */
export function SearchBox({ big = false, id }: { big?: boolean; id?: string }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(-1);
  const [results, setResults] = useState<Entry[]>([]);
  const dq = useDebounced(q, 90);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const nav = useNavigate();

  useEffect(() => { let alive = true; search(dq).then((r) => { if (alive) { setResults(r); setSel(-1); } }); return () => { alive = false; }; }, [dq]);
  useEffect(() => {
    const click = (e: MouseEvent) => { if (!form.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("click", click);
    return () => document.removeEventListener("click", click);
  }, []);
  useEffect(() => { form.current?.querySelector(".suggest a.sel")?.scrollIntoView({ block: "nearest" }); }, [sel]);

  const go = (href: string) => { setOpen(false); setQ(""); input.current?.blur(); nav(href); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(0, Math.min(results.length - 1, s + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = results[Math.max(sel, 0)];
    if (target) go(target.href);
    else if (q.trim()) go(`/pokedex?q=${encodeURIComponent(q.trim())}`);
  };
  const show = open && !!q.trim();
  return (
    <form ref={form} className={big ? "big-search" : "topsearch"} autoComplete="off" role="search" onSubmit={submit}>
      <div className="field">
        <Ic n="search" />
        <input ref={input} id={id} className="input" type="search" value={q} placeholder={t(big ? "home_ph" : "search_ph")} aria-label={t("search")}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey} />
        {!big && <kbd>/</kbd>}
      </div>
      {show && (
        <div className="suggest">
          {results.length ? results.map((r, i) => (
            <Link key={r.href} to={r.href} className={i === sel ? "sel" : undefined} onClick={(e) => { e.preventDefault(); go(r.href); }}>
              {r.mon ? <MonImg p={r.mon} /> : <span className="sico">{r.img || <Ic n={r.icon || "info"} />}</span>}
              <span><b>{r.label}</b> <small>{r.sub}</small></span>
              <span className="kind">{t(r.k)}</span>
            </Link>
          )) : <EmptyBox>{t("nothing")}</EmptyBox>}
        </div>
      )}
    </form>
  );
}
