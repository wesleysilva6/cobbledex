// Barra lateral de navegação.
import { NavLink, useLocation } from "react-router-dom";
import { t, tr } from "../lib/i18n";
import { Ic } from "../lib/icons";

type NavItem = [to: string, icon: string, label: string, count?: string];
export const NAV: [string, NavItem[]][] = [
  ["g_explore", [["/", "home", "n_home"], ["/pokedex", "dex", "n_dex", "dex"], ["/spawns", "map", "n_spawns"], ["/structures", "castle", "n_structures", "st"]]],
  ["g_battle", [["/moves", "sword", "n_moves", "mv"], ["/abilities", "spark", "n_abilities"], ["/types", "flame", "n_types"], ["/natures", "leaf", "n_natures"], ["/compare", "scale", "n_compare"], ["/team", "ball", "n_team"]]],
  ["g_arena", [["/tournaments", "trophy", "n_tournaments"], ["/ranking", "medal", "n_ranking"], ["/trainers", "users", "n_trainers"], ["/versus", "versus", "n_versus"], ["/challenges", "target", "n_challenges"], ["/bolao", "ticket", "n_bolao"], ["/stats", "chart", "n_stats"], ["/hall", "crown", "n_hall"], ["/wheel", "wheel", "n_wheel"]]],
  ["g_world", [["/items", "bag", "n_items"], ["/berries", "berry", "n_berries"], ["/fossils", "bone", "n_fossils"]]],
  ["g_help", [["/faq", "help", "n_faq"]]],
];
// páginas de detalhe acendem o item da lista correspondente
const ALIAS: Record<string, string> = { pokemon: "/pokedex", structure: "/structures", move: "/moves", ability: "/abilities", item: "/items", tournament: "/tournaments", trainer: "/trainers", more: "/berries" };

export function Sidebar({ counts, foot }: { counts: Record<string, number | undefined>; foot: React.ReactNode }) {
  const { pathname } = useLocation();
  const seg = pathname.split("/")[1] || "";
  const active = ALIAS[seg] ?? "/" + seg;
  return (
    <aside className="sidebar" aria-label={tr("Navegação", "Navigation")}>
      {NAV.map(([g, links]) => (
        <div key={g} className="nav-group">
          <div className="nav-title">{t(g)}</div>
          {links.map(([to, icon, label, cnt]) => (
            <NavLink key={to} to={to} className={() => `nav-link${active === to ? " active" : ""}`} data-tip={t(label)}>
              <Ic n={icon} /><span className="label">{t(label)}</span>
              {cnt && counts[cnt] ? <span className="count">{counts[cnt]}</span> : null}
            </NavLink>
          ))}
        </div>
      ))}
      <div className="sidebar-foot">{foot}</div>
    </aside>
  );
}
