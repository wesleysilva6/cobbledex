// Escolha de até 6 Pokémon (montador de time e times dos torneios).
import { useMemo, useState } from "react";
import { tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { MonImg, TypeIcon, typeName, tcVar, norm, dexNum } from "../lib/ui";
import type { Mon } from "../lib/data";

/** Lê um time de um link do montador (…/team?t=a,b,c) ou de uma lista "a, b, c" com ids ou nomes. */
export function parseTeam(text: string, dex: Mon[]): string[] {
  const raw = (() => { try { return new URL(text.trim()).searchParams.get("t") ?? text; } catch { return text; } })();
  const byName = new Map(dex.map((d) => [norm(d.name), d.id]));
  const ids = new Set(dex.map((d) => d.id));
  return raw.split(/[,\n;]+/).map((x) => x.trim()).filter(Boolean)
    .map((x) => (ids.has(x) ? x : byName.get(norm(x)) ?? "")).filter(Boolean).slice(0, 6);
}

export function TeamPicker({ value, onChange, dex, allowed = [], max = 6 }: { value: string[]; onChange: (v: string[]) => void; dex: Mon[]; allowed?: string[]; max?: number }) {
  const [qq, setQ] = useState("");
  const byId = useMemo(() => Object.fromEntries(dex.map((d) => [d.id, d])), [dex]);
  const impl = useMemo(() => dex.filter((d) => d.impl).sort((a, b) => a.num - b.num), [dex]);
  const n = norm(qq.trim());
  const hits = useMemo(() => (n ? impl.filter((d) => norm(d.name).includes(n) || String(d.num) === n) : impl).slice(0, 40), [impl, n]);
  const off = (p?: Mon) => !!p && allowed.length > 0 && !p.types.some((t) => allowed.includes(t));
  const add = (id: string) => { if (value.length < max) onChange([...value, id]); };
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= value.length) return; const v = [...value]; [v[i], v[j]] = [v[j], v[i]]; onChange(v); };

  return (
    <div className="team-picker">
      <div className="tp-slots">
        {Array.from({ length: max }, (_, i) => {
          const p = byId[value[i]];
          return p ? (
            <div key={i} className={`tp-slot full${off(p) ? " off" : ""}`} style={tcVar(p.types[0])}>
              <MonImg p={p} alt={p.name} />
              <b>{p.name}</b>
              <span className="tp-types">{p.types.map((t) => <i key={t} style={tcVar(t)} title={typeName(t)}><TypeIcon tp={t} /></i>)}</span>
              {off(p) && <small className="warn-text">{tr("tipo fora da regra", "type not allowed")}</small>}
              <span className="tp-acts">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={tr("Mover para a esquerda", "Move left")}><Ic n="left" /></button>
                <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={tr("Tirar", "Remove")}><Ic n="x" /></button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label={tr("Mover para a direita", "Move right")}><Ic n="right" /></button>
              </span>
            </div>
          ) : <div key={i} className="tp-slot"><span className="tp-ball" /><small>{i + 1}</small></div>;
        })}
      </div>
      {value.length < max && <>
        <label className="tp-search"><Ic n="search" /><input className="input" value={qq} onChange={(e) => setQ(e.target.value)} placeholder={tr("Buscar Pokémon pelo nome ou número…", "Search Pokémon by name or number…")} /></label>
        <div className="tp-hits">{hits.map((d) => (
          <button type="button" key={d.id} className={`tp-hit${off(d) ? " off" : ""}`} onClick={() => add(d.id)} title={off(d) ? tr("Tipo fora da regra do torneio", "Type not allowed in this tournament") : d.name}>
            <MonImg p={d} /><span><b>{d.name}</b><small>{dexNum(d.num)} · {d.types.map(typeName).join(" / ")}</small></span>
          </button>
        ))}{!hits.length && <p className="muted">{tr("Nada encontrado.", "Nothing found.")}</p>}</div>
      </>}
    </div>
  );
}
