// Ícones próprios dos 18 tipos (SVG 24×24). Partes "vazadas" usam a cor do tipo (--tc) para recortar.
import type { CSSProperties } from "react";

const CUT = 'fill="var(--tc, #222)"';
const LINE = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';

const P: Record<string, string> = {
  normal: `<circle cx="12" cy="12" r="7.5" ${LINE} stroke-width="3.4"/>`,
  fire: `<path d="M12 1.8c.9 3.4 5.6 5.6 5.6 11.2A5.6 5.6 0 0 1 6.4 13c0-2.6 1.3-4.4 2.7-5.6-.1 2.2.8 3.6 2.2 3.9-.6-3.3-.2-6.2.7-9.5z"/><path d="M12 13.2c.4 1.5 2.3 2.4 2.3 4.2a2.3 2.3 0 0 1-4.6 0c0-1.5 1.1-2.4 2.3-4.2z" ${CUT}/>`,
  water: `<path d="M12 2.2S5.2 10 5.2 14.6a6.8 6.8 0 0 0 13.6 0C18.8 10 12 2.2 12 2.2z"/><path d="M8.6 14.4a3.4 3.4 0 0 0 3 3.4" ${LINE} stroke="var(--tc,#222)" stroke-width="1.6"/>`,
  electric: `<path d="M14 1.6 4.6 13.6h6.2L9.4 22.4l10-12.6h-6.4z"/>`,
  grass: `<path d="M20.5 3.5C9.6 3.5 3.8 9.3 3.8 16.4c0 1.3.2 2.6.6 3.9 2.4-6.9 6.6-10.3 11-12.2-4.4 2.8-7.6 6.6-9.2 12.2 9.8.2 14.3-6.8 14.3-16.8z"/>`,
  ice: `<g ${LINE} stroke-width="2.3"><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/><path d="m9 3.6 3 2.6 3-2.6M9 20.4l3-2.6 3 2.6M3.4 11l3.7-1.3-.7-3.8M20.6 13l-3.7 1.3.7 3.8M3.4 13l3.7 1.3-.7 3.8M20.6 11l-3.7-1.3.7-3.8"/></g>`,
  fighting: `<path d="M5.4 9a2.4 2.4 0 0 1 2.4-2.4h9.8A2.6 2.6 0 0 1 20.2 9.2v5.2a6.4 6.4 0 0 1-6.4 6.4h-2.6a5.8 5.8 0 0 1-5.8-5.8z"/><path d="M9.6 6.8v3.4M13 6.8v3.4M16.4 6.8v3.4M5.6 13h5.6a1.7 1.7 0 0 0 0-3.4H8.4" ${LINE} stroke="var(--tc,#222)" stroke-width="1.5"/><path d="M7 4.2h10.6" ${LINE} stroke-width="2.2"/>`,
  poison: `<path d="M12 2.6a7.4 7.4 0 0 0-7.4 7.4c0 2.6 1.3 4.6 3.2 5.7v3.9h8.4v-3.9c1.9-1.1 3.2-3.1 3.2-5.7A7.4 7.4 0 0 0 12 2.6z"/><circle cx="9.2" cy="10.4" r="1.9" ${CUT}/><circle cx="14.8" cy="10.4" r="1.9" ${CUT}/><path d="M10.4 16.8v2.6M13.6 16.8v2.6" ${LINE} stroke="var(--tc,#222)" stroke-width="1.3"/><circle cx="19.6" cy="19.4" r="1.6"/><circle cx="4.6" cy="20.4" r="1.1"/>`,
  ground: `<path d="M1.8 20.2 8.6 6.4l4.3 7.6 2.7-3.9 6.6 10.1z"/><path d="m8.6 6.4 1.8 5.6-1.6 1.6M15.6 10.1l.6 4.1" ${LINE} stroke="var(--tc,#222)" stroke-width="1.3"/>`,
  flying: `<path d="M2.6 13.4C5.6 6.4 11.8 4 21.4 3.8c-1 3-3.2 5-6.2 6 2.2.1 3.8-.2 5.4-1-1.6 3.2-4.3 5.2-8.5 5.6 1.5.3 2.9.2 4.2-.3-2.6 3.6-6.8 5.2-13.2 4.8 1.6-1 2.6-2.2 3.2-3.3-1.4-.1-2.6-.7-3.7-2.2z"/>`,
  psychic: `<path d="M12 4.6C6.2 4.6 2 12 2 12s4.2 7.4 10 7.4S22 12 22 12s-4.2-7.4-10-7.4z"/><circle cx="12" cy="12" r="4" ${CUT}/><circle cx="12" cy="12" r="1.8"/>`,
  bug: `<path d="M5.2 8.4 2.6 6.4M18.8 8.4l2.6-2M5 13.6H1.8M19 13.6h3.2M5.6 18.4l-2.2 2.2M18.4 18.4l2.2 2.2M10.4 3.6 9 1.6M13.6 3.6 15 1.6" ${LINE} stroke-width="1.8"/><circle cx="12" cy="6.2" r="3"/><ellipse cx="12" cy="14.6" rx="5.6" ry="6.8"/><path d="M12 9.6v11.6" ${LINE} stroke="var(--tc,#222)" stroke-width="1.4"/>`,
  rock: `<path d="M7.8 2.8h7.6l6 6.6-2 9.2-7.2 2.8-8.2-3.2-2-8.4z"/><path d="m7.8 2.8 2.1 6.6h5.6l5.9.1M9.9 9.4l-5.7 8.8M15.5 9.4l3.9 9.2" ${LINE} stroke="var(--tc,#222)" stroke-width="1.3"/>`,
  ghost: `<path d="M12 2.4a7.6 7.6 0 0 0-7.6 7.6v11.4l3-2.3 2.4 2.3 2.2-2.3 2.2 2.3 2.4-2.3 3 2.3V10A7.6 7.6 0 0 0 12 2.4z"/><ellipse cx="9.2" cy="10.6" rx="1.5" ry="2" ${CUT}/><ellipse cx="14.8" cy="10.6" rx="1.5" ry="2" ${CUT}/>`,
  dragon: `<path d="M12 1.8 21.6 12 12 22.2 2.4 12z"/><path d="M12 6.2c1.6 2.2 1.6 9.4 0 11.6-1.6-2.2-1.6-9.4 0-11.6z" ${CUT}/>`,
  dark: `<path d="M15.2 2.6a9.4 9.4 0 1 0 6.2 16.2 7.8 7.8 0 0 1-6.2-16.2z"/><circle cx="18.6" cy="6.4" r="1.2"/>`,
  steel: `<path d="M12 1.8 20.9 7v10L12 22.2 3.1 17V7z"/><circle cx="12" cy="12" r="4" ${CUT}/>`,
  fairy: `<path d="M12 1.6c1 5.8 3 8.2 9.4 10.4-6.4 2.2-8.4 4.6-9.4 10.4-1-5.8-3-8.2-9.4-10.4 6.4-2.2 8.4-4.6 9.4-10.4z"/><circle cx="19.4" cy="4.4" r="1.5"/><circle cx="4.6" cy="19.6" r="1.1"/>`,
};

/** Conteúdo SVG (24×24) do ícone do tipo, para desenhar dentro de outro <svg>. */
export const typeSvg = (tp: string) => P[tp] || "";

/** <svg> do tipo. Herda a cor do texto (currentColor); recortes usam --tc. */
export function TypeIcon({ tp, className = "ticon" }: { tp: string; className?: string }) {
  if (!P[tp]) return null;
  return <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" dangerouslySetInnerHTML={{ __html: P[tp] }} />;
}
/** Ícone dentro de um círculo da cor do tipo. */
export function TypeBadge({ tp, className = "" }: { tp: string; className?: string }) {
  return (
    <span className={`tbadge ${className}`} style={{ "--tc": `var(--t-${tp})` } as CSSProperties}>
      <TypeIcon tp={tp} />
    </span>
  );
}
