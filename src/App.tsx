// Moldura (topo + barra lateral + rodapé) e rotas.
import { Suspense, lazy, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Route, Routes, useLocation, Link } from "react-router-dom";
import { t, tr, lang, setLang, locale } from "./lib/i18n";
import { Ic } from "./lib/icons";
import { PageLoading, EmptyBox } from "./lib/ui";
import { getMeta, useAsync } from "./lib/data";
import { SearchBox } from "./components/SearchBox";
import { Sidebar } from "./components/Sidebar";
import { AdminMenu } from "./components/AdminMenu";
import { AuthCtx, useAuthState } from "./arena/auth";

// carregamento sob demanda: cada página vira um pedaço separado do bundle
const pick = <M extends Record<string, unknown>>(f: () => Promise<M>, k: keyof M) => lazy(() => f().then((m) => ({ default: m[k] as ComponentType })));
const Home = lazy(() => import("./pages/Home"));
const Pokedex = lazy(() => import("./pages/Pokedex"));
const Pokemon = lazy(() => import("./pages/Pokemon"));
const Spawns = lazy(() => import("./pages/Spawns"));
const Structures = lazy(() => import("./pages/Structures"));
const StructureDetail = pick(() => import("./pages/Structures"), "StructureDetail");
const Moves = lazy(() => import("./pages/Moves"));
const MoveDetail = pick(() => import("./pages/Moves"), "MoveDetail");
const Abilities = lazy(() => import("./pages/Abilities"));
const AbilityDetail = pick(() => import("./pages/Abilities"), "AbilityDetail");
const Items = lazy(() => import("./pages/Items"));
const ItemDetail = pick(() => import("./pages/Items"), "ItemDetail");
const Types = lazy(() => import("./pages/Types"));
const Berries = pick(() => import("./pages/More"), "Berries");
const Fossils = pick(() => import("./pages/More"), "Fossils");
const Natures = pick(() => import("./pages/More"), "Natures");
const Compare = lazy(() => import("./pages/Compare"));
const Faq = lazy(() => import("./pages/Faq"));
const Tournaments = lazy(() => import("./arena/Tournaments"));
const TournamentPage = pick(() => import("./arena/Tournaments"), "TournamentPage");
const Trainers = lazy(() => import("./arena/Trainers"));
const TrainerPage = pick(() => import("./arena/Trainers"), "TrainerPage");
const Ranking = lazy(() => import("./arena/Ranking"));
const Versus = lazy(() => import("./arena/Versus"));
const Team = lazy(() => import("./pages/Team"));
const Wheel = lazy(() => import("./pages/Wheel"));
const Challenges = lazy(() => import("./arena/Challenges"));
const Bolao = lazy(() => import("./arena/Bolao"));
const Stats = lazy(() => import("./arena/Stats"));
const Hall = lazy(() => import("./arena/Hall"));
const DraftPage = lazy(() => import("./arena/Draft"));
const CommandPalette = lazy(() => import("./components/CommandPalette"));
const Admin = lazy(() => import("./arena/Admin"));
const History = lazy(() => import("./arena/History"));

const mobile = () => matchMedia("(max-width: 980px)").matches;

function NotFound() {
  return <EmptyBox icon="warn"><h2>{t("oops")}</h2><p>{tr("Página não encontrada.", "Page not found.")}</p><Link className="btn" to="/">{t("back_home")}</Link></EmptyBox>;
}

function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { data: meta } = useAsync(() => getMeta());
  const auth = useAuthState();
  const [isMobile, setMobile] = useState(mobile());
  const [palette, setPalette] = useState(false);
  const root = document.documentElement;

  useEffect(() => {
    const r = () => setMobile(mobile());
    addEventListener("resize", r);
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((x) => !x); return; }
      const el = document.activeElement as HTMLElement | null;
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(el?.tagName || "") && !el?.isContentEditable) {
        e.preventDefault();
        (document.getElementById("homeq") || document.getElementById("q"))?.focus();
      }
    };
    document.addEventListener("keydown", k);
    return () => { removeEventListener("resize", r); document.removeEventListener("keydown", k); };
  }, []);
  useEffect(() => { root.classList.remove("drawer"); window.scrollTo(0, 0); setPalette(false); }, [pathname]);
  useEffect(() => {
    if (meta?.kind === "modrinth") document.title = `CobbleDex — ${tr("Guia do", "Guide to")} ${meta.packName}`;
  }, [meta]);

  const toggle = () => {
    if (mobile()) root.classList.toggle("drawer");
    else { root.classList.toggle("mini"); localStorage.setItem("sidebar", root.classList.contains("mini") ? "mini" : "full"); }
  };
  const c = (meta?.counts || {}) as Record<string, number>;
  const counts: Record<string, number | undefined> = { dex: c.implemented, st: c.structures, mv: c.moves };
  const built = meta ? new Date(meta.builtAt).toLocaleDateString(locale) : "";

  return (
    <AuthCtx.Provider value={auth}>
      <header className="topbar">
        <button className="icon-btn" id="menuBtn" onClick={toggle} aria-label={t(isMobile ? "menu" : "collapse")}><Ic n={isMobile ? "menu" : "sidebar"} /></button>
        <Link className="brand" to="/">
          <img src="/assets/img/icon.svg" alt="" width={30} height={30} />
          <span className="word">Cobble<b>Dex</b></span>
          <span className="pack">{meta ? (meta.kind === "modrinth" ? `${meta.packName} ${meta.packVersion}` : `Cobblemon ${meta.ref}`) : "COBBLEVERSE"}</span>
        </Link>
        <SearchBox id="q" />
        <button className="icon-btn palette-btn" onClick={() => setPalette(true)} title={tr("Busca rápida (Ctrl+K)", "Quick search (Ctrl+K)")} aria-label={tr("Busca rápida", "Quick search")}><Ic n="command" /></button>
        <div className="lang-switch" role="group" aria-label="Idioma / Language">
          {(["pt", "en"] as const).map((l) => <button key={l} className={lang === l ? "on" : ""} onClick={() => l !== lang && setLang(l)}>{l.toUpperCase()}</button>)}
        </div>
        <AdminMenu />
      </header>

      {palette && <Suspense fallback={null}><CommandPalette onClose={() => setPalette(false)} /></Suspense>}
      <Sidebar counts={counts} foot={meta && (meta.kind === "modrinth" ? <><b>{meta.packName} {meta.packVersion}</b><br />Cobblemon {meta.cobblemonVersion} · MC {meta.minecraft}</> : <>Cobblemon {meta.ref}</>)} />
      <div className="scrim" onClick={() => root.classList.remove("drawer")} />

      <div className="main">
        <main id="view" tabIndex={-1} key={pathname} className="enter">{children}</main>
        <footer className="footer">
          <p>{t("footer_fan")}</p>
          <p>{t("footer_art")}{" "}
            {(meta?.assetCredits || []).map((x: { url: string; name: string; licenseUrl: string; license: string }, i: number) => (
              <span key={i}><a href={x.url} target="_blank" rel="noopener">{x.name}</a> (<a href={x.licenseUrl} target="_blank" rel="noopener">{x.license}</a>) · </span>
            ))}
            <a href="https://github.com/PokeAPI/sprites" target="_blank" rel="noopener">PokeAPI/sprites</a>
          </p>
          {meta && <p className="muted">
            {meta.kind === "modrinth"
              ? <>{t("data_from")} <a href={meta.packUrl} target="_blank" rel="noopener">{meta.packName}</a> {meta.packVersion} (Cobblemon {meta.cobblemonVersion}, Minecraft {meta.minecraft}) · {t("updated")} {built}</>
              : <>Cobblemon {meta.ref} · {t("updated")} {built}</>}
          </p>}
        </footer>
      </div>
    </AuthCtx.Provider>
  );
}

export default function App() {
  return (
    <Shell>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/pokedex" element={<Pokedex />} />
          <Route path="/pokemon/:id" element={<Pokemon />} />
          <Route path="/spawns" element={<Spawns />} />
          <Route path="/structures" element={<Structures />} />
          <Route path="/structure/:id" element={<StructureDetail />} />
          <Route path="/moves" element={<Moves />} />
          <Route path="/move/:id" element={<MoveDetail />} />
          <Route path="/abilities" element={<Abilities />} />
          <Route path="/ability/:id" element={<AbilityDetail />} />
          <Route path="/items" element={<Items />} />
          <Route path="/item/:id" element={<ItemDetail />} />
          <Route path="/types" element={<Types />} />
          <Route path="/berries" element={<Berries />} />
          <Route path="/more" element={<Berries />} />
          <Route path="/fossils" element={<Fossils />} />
          <Route path="/natures" element={<Natures />} />
          <Route path="/compare" element={<Compare />} />
          <Route path="/team" element={<Team />} />
          <Route path="/faq" element={<Faq />} />
          <Route path="/tournaments" element={<Tournaments />} />
          <Route path="/tournament/:id" element={<TournamentPage />} />
          <Route path="/trainers" element={<Trainers />} />
          <Route path="/trainer/:id" element={<TrainerPage />} />
          <Route path="/ranking" element={<Ranking />} />
          <Route path="/versus" element={<Versus />} />
          <Route path="/wheel" element={<Wheel />} />
          <Route path="/challenges" element={<Challenges />} />
          <Route path="/bolao" element={<Bolao />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/hall" element={<Hall />} />
          <Route path="/draft/:id" element={<DraftPage />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/history" element={<History />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </Shell>
  );
}
