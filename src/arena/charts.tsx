// Gráficos simples em HTML/CSS: barras horizontais (uma série) e vitórias × derrotas (duas séries).
// Cores validadas para o fundo escuro do site (--viz-1 azul, --viz-2 laranja); o texto nunca usa a cor da série.
import type { ReactNode } from "react";
import { tr } from "../lib/i18n";
import { cssVars } from "../lib/ui";

export type BarRow = { key: string; label: ReactNode; value: number; text: string; tip: string };

/** Barras horizontais de uma série só (sem legenda), valor na ponta, dica ao passar o mouse. */
export function HBars({ rows, max, ariaLabel }: { rows: BarRow[]; max?: number; ariaLabel: string }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="hbars" aria-label={ariaLabel}>
      {rows.map((r) => (
        <li key={r.key} title={r.tip} tabIndex={0} aria-label={r.tip}>
          <span className="hb-label">{r.label}</span>
          <span className="hb-track"><i style={cssVars({ "--w": `${(r.value / top) * 100}%` })} /></span>
          <b className="hb-val">{r.text}</b>
        </li>
      ))}
    </ul>
  );
}

export type WLRow = { key: string; label: ReactNode; wins: number; losses: number; tip: string };

/** Vitórias e derrotas empilhadas (2 séries): legenda em cima e números dentro dos segmentos. */
export function WLBars({ rows }: { rows: WLRow[] }) {
  const top = Math.max(1, ...rows.map((r) => r.wins + r.losses));
  return (
    <div className="wlbars">
      <div className="wl-legend"><span><i className="s1" /> {tr("Vitórias", "Wins")}</span><span><i className="s2" /> {tr("Derrotas", "Losses")}</span></div>
      <ul>
        {rows.map((r) => (
          <li key={r.key} title={r.tip} tabIndex={0} aria-label={r.tip}>
            <span className="hb-label">{r.label}</span>
            <span className="wl-track" style={cssVars({ "--w": `${((r.wins + r.losses) / top) * 100}%` })}>
              {r.wins > 0 && <i className="s1" style={{ flexGrow: r.wins }}><em>{r.wins}</em></i>}
              {r.losses > 0 && <i className="s2" style={{ flexGrow: r.losses }}><em>{r.losses}</em></i>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
