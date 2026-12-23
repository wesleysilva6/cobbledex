// O i18n lê o idioma do navegador ao carregar: nos testes, português fixo.
const store = new Map<string, string>([["lang", "pt"]]);
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
  document: { documentElement: {} },
});
