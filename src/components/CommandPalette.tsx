// Busca rápida (Ctrl+K): páginas do site, Pokémon, golpes, itens, estruturas, treinadores e torneios.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { t, tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { MonImg, norm } from "../lib/ui";
import { search } from "./SearchBox";
import { NAV } from "./Sidebar";

type Item = { href: string; label: string; sub?: string; kind: string; icon?: string; img?: ReactNode };
const RECENT_KEY = "cobbledex.recent";
const readRecent = (): Item[] => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]").slice(0, 6); } catch { return []; } };

export default function CommandPalette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [found, setFound] = useState<Item[]>([]);
  const [arena, setArena] = useState<Item[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const nav = useNavigate();

  const pages = useMemo<Item[]>(() => NAV.flatMap(([g, links]) => links.map(([href, icon, label]) => ({ href, label: t(label), sub: t(g), kind: tr("Página", "Page"), icon }))), []);
  // treinadores e torneios só são buscados quando a paleta abre
  useEffect(() => {
    import("../arena/api").then((m) => Promise.all([m.listTrainers(), m.listTournaments()])).then(([ts, tours]) => setArena([
      ...ts.map((x) => ({ href: `/trainer/${x.id}`, label: x.name, sub: x.nickname ? `@${x.nickname}` : undefined, kind: tr("Treinador", "Trainer"), icon: "users" })),
      ...tours.map((x) => ({ href: `/tournament/${x.id}`, label: x.name, kind: tr("Torneio", "Tournament"), icon: "trophy" })),
    ])).catch(() => {});
  }, []);
  useEffect(() => {
    let alive = true;
    search(q, 10).then((r) => alive && setFound(r.map((e) => ({ href: e.href, label: e.label, sub: e.sub, kind: t(e.k), icon: e.icon, img: e.mon ? <MonImg p={e.mon} /> : e.img }))));
    return () => { alive = false; };
  }, [q]);

  const items = useMemo(() => {
    const n = norm(q.trim());
    if (!n) return [...readRecent(), ...pages.filter((p) => !readRecent().some((r) => r.href === p.href))];
    const match = (x: Item) => norm(x.label + " " + (x.sub || "")).includes(n);
    const pg = pages.filter(match), ar = arena.filter(match).slice(0, 6);
    const seen = new Set<string>();
    return [...pg, ...ar, ...found].filter((x) => (seen.has(x.href) ? false : (seen.add(x.href), true))).slice(0, 18);
  }, [q, pages, arena, found]);
  useEffect(() => { setSel(0); }, [q]);
  useEffect(() => { list.current?.querySelector(".cp-item.sel")?.scrollIntoView({ block: "nearest" }); }, [sel]);
  useEffect(() => {
    document.documentElement.classList.add("modal-open");
    return () => document.documentElement.classList.remove("modal-open");
  }, []);

  const go = (it: Item) => {
    const rec = [{ href: it.href, label: it.label, sub: it.sub, kind: it.kind, icon: it.icon || (it.img ? "dex" : undefined) }, ...readRecent().filter((r) => r.href !== it.href)].slice(0, 6);
    localStorage.setItem(RECENT_KEY, JSON.stringify(rec));
    onClose();
    nav(it.href);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); if (items[sel]) go(items[sel]); }
    else if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };

  return createPortal(
    <div className="modal-back cp-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cp" role="dialog" aria-modal="true" aria-label={tr("Busca rápida", "Quick search")}>
        <label className="cp-field"><Ic n="search" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder={tr("Ir para… Pokémon, página, treinador, torneio, item", "Go to… Pokémon, page, trainer, tournament, item")} aria-label={tr("Buscar", "Search")} />
          <kbd>Esc</kbd>
        </label>
        <div className="cp-list" ref={list} role="listbox">
          {!q.trim() && readRecent().length > 0 && <div className="cp-group">{tr("Recentes", "Recent")}</div>}
          {items.map((it, i) => (
            <button key={it.href + i} type="button" role="option" aria-selected={i === sel} className={`cp-item${i === sel ? " sel" : ""}`} onMouseMove={() => setSel(i)} onClick={() => go(it)}>
              <span className="cp-ico">{it.img || <Ic n={it.icon || "arrow"} />}</span>
              <span className="cp-txt"><b>{it.label}</b>{it.sub && <small>{it.sub}</small>}</span>
              <span className="cp-kind">{it.kind}</span>
            </button>
          ))}
          {!items.length && <p className="muted cp-empty">{t("nothing")}</p>}
        </div>
        <div className="cp-foot"><span><kbd>↑</kbd><kbd>↓</kbd> {tr("navegar", "move")}</span><span><kbd>Enter</kbd> {tr("abrir", "open")}</span><span><kbd>Ctrl</kbd>+<kbd>K</kbd> {tr("abre de qualquer página", "opens from any page")}</span></div>
      </div>
    </div>,
    document.body,
  );
}
