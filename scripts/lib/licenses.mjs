// Quais camadas do modpack podem ter modelos, texturas e ícones publicados no site (repositório público).
// Conferido em 22/12/2026, nas licenças declaradas pelos mods e nas páginas do Modrinth:
//   Cobblemon ............ assets CC BY 3.0 (arquivo "license" ao lado de cada modelo)
//   Mega Showdown / ZA Mega  assets CC BY-NC-SA 4.0 (seção 1.4 da MEGA SHOWDOWN LICENSE v2.1)
//   CobbleCuisine ........ MIT
//   Legendary Monuments .. MPL-2.0
// Ficam de fora:
//   AllTheMons (ATMxMSD RP): a licença proíbe distribuir assets extraídos sem autorização por escrito.
//   LumyMon: CC BY-NC-ND 4.0 + "não reenviar sem permissão".
//   Resourcepacks de terceiros do COBBLEVERSE (Cavs, Hydro, MissingMons, MundialMons, Pokemans,
//   FullyHisuianStarters, PokeRods3D, COBBLEVERSE RP…): sem licença que permita redistribuir.
// O filtro só liga com PUBLIC_ASSETS=1; sem isso (uso local) todos os packs entram.
// Quem tiver autorização de algum autor pode incluir a camada com ASSET_EXTRA_LAYERS (regex no nome da camada).

const ALLOWED = [
  /^mod:Cobblemon-/i,
  /^rp:cobblemon:/i, // resourcepacks embutidos no jar do Cobblemon
  /^mod:mega_showdown-/i,
  /^rp:mega_showdown:/i,
  /^mod:zamega-/i,
  /^mod:cobblecuisine-/i,
  /^mod:LegendaryMonuments-/i,
  /^cobblemon \(gitlab\)/i, // modo DATA_SOURCE=gitlab (Cobblemon puro)
];

const extra = process.env.ASSET_EXTRA_LAYERS ? new RegExp(process.env.ASSET_EXTRA_LAYERS, "i") : null;

/** Filtro só é aplicado com PUBLIC_ASSETS=1 (site publicado). Para uso local, todos os packs entram. */
export const PUBLIC = process.env.PUBLIC_ASSETS === "1";

/** true se arquivos desta camada podem ser copiados para o site. */
export const assetAllowed = (layer) => !PUBLIC || ALLOWED.some((re) => re.test(String(layer))) || !!extra?.test(String(layer));

/** Créditos exibidos no site para os assets publicados. */
export const ASSET_CREDITS = [
  { name: "Cobblemon", url: "https://gitlab.com/cable-mc/cobblemon", license: "CC BY 3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0/" },
  { name: "Mega Showdown", url: "https://modrinth.com/mod/cobblemon-mega-showdown", license: "CC BY-NC-SA 4.0", licenseUrl: "https://github.com/yajatkaul/CobblemonMegaShowdown/blob/main/LICENSE.md" },
  { name: "ZA Mega (Mega Showdown addon)", url: "https://modrinth.com/search?q=zamega", license: "CC BY-NC-SA 4.0", licenseUrl: "https://github.com/yajatkaul/CobblemonMegaShowdown/blob/main/LICENSE.md" },
  { name: "CobbleCuisine", url: "https://modrinth.com/search?q=cobblecuisine", license: "MIT", licenseUrl: "https://opensource.org/license/mit" },
  { name: "Legendary Monuments", url: "https://modrinth.com/search?q=legendary%20monuments", license: "MPL-2.0", licenseUrl: "https://mozilla.org/MPL/2.0/" },
];

/** Créditos de todos os packs de arte (uso local, sem filtro). */
export const ALL_CREDITS = [
  ...ASSET_CREDITS,
  { name: "AllTheMons", url: "https://modrinth.com/mod/allthemons", license: "AllTheMons License", licenseUrl: "https://github.com/Lvnatic-T/AllTheMons/blob/main/src/LICENSE.md" },
  { name: "LumyMon", url: "https://modrinth.com/mod/lumymon", license: "CC BY-NC-ND 4.0", licenseUrl: "https://creativecommons.org/licenses/by-nc-nd/4.0/" },
  { name: "COBBLEVERSE resourcepacks", url: "https://modrinth.com/modpack/cobbleverse", license: "©", licenseUrl: "https://modrinth.com/modpack/cobbleverse" },
];

