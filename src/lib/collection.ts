// Coleção pessoal (só neste navegador): Pokémon favoritos e já capturados.
import { useSyncExternalStore } from "react";

export type ListName = "fav" | "caught";
const KEYS: Record<ListName, string> = { fav: "cobbledex.fav", caught: "cobbledex.caught" };
const read = (k: ListName): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(KEYS[k]) || "[]")); } catch { return new Set(); } };
const state: Record<ListName, Set<string>> = { fav: read("fav"), caught: read("caught") };
let snap = { ...state };
const subs = new Set<() => void>();
const emit = () => { snap = { ...state }; subs.forEach((f) => f()); };

export function toggle(list: ListName, id: string, on?: boolean) {
  const s = new Set(state[list]);
  const want = on ?? !s.has(id);
  if (want) s.add(id); else s.delete(id);
  state[list] = s;
  localStorage.setItem(KEYS[list], JSON.stringify([...s]));
  emit();
}

// outra aba mudou a coleção: acompanha
if (typeof window !== "undefined") addEventListener("storage", (e) => {
  for (const k of Object.keys(KEYS) as ListName[]) if (e.key === KEYS[k]) { state[k] = read(k); emit(); }
});

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** { fav, caught } como conjuntos; re-renderiza quando muda. */
export const useCollection = () => useSyncExternalStore(subscribe, () => snap);
