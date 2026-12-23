# CobbleDex

Site em **React + TypeScript** (Vite), em português e inglês, com Pokédex (com os modelos 3D animados do jogo), spawns, estruturas e como localizá-las, golpes, habilidades, itens, frutas, fósseis, naturezas, tabela de tipos e dúvidas frequentes do modpack **COBBLEVERSE** (Cobblemon). Os dados são extraídos automaticamente dos arquivos do modpack no Modrinth e convertidos em JSON por um script.

Tem também a **Arena**: cadastro de treinadores (com foto e elemento), torneios em mata-mata ou pontos corridos com premiação, lançamento de resultados e o ranking do "Mestre Pokémon". A Arena guarda tudo no **Supabase**; o site fica na **Vercel**.

## Estrutura

```
index.html               entrada do Vite
src/main.tsx             monta o app (React Router)
src/App.tsx              moldura (topo, barra lateral, rodapé) e rotas
src/pages/*.tsx          telas do guia (Pokédex, spawns, estruturas, golpes…)
src/arena/*.tsx          Arena: torneios, treinadores, ranking, admin
src/arena/api.ts         cliente Supabase, chaveamento e pontos corridos
src/lib/                 dados, i18n, ícones, utilitários e visualizador 3D (three.js)
src/styles/              style.css (visual geral) e arena.css
public/data/             JSON gerados, modelos e texturas (não editar à mão)
public/img/              ícones dos Pokémon e dos itens (gerados)
scripts/build-data.mjs   gera public/data a partir do modpack
.github/workflows/       atualiza public/data todo dia (só commita se mudou)
```

## Rodar localmente

Precisa de Node 20+.

```bash
npm install
cp .env.example .env.local   # preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
npm run dev                  # http://localhost:5173
npm run build                # gera dist/
```

## Arena (Supabase)

- Tabelas: `trainers`, `tournaments`, `tournament_participants`, `matches` e a view `ranking`. Fotos ficam no bucket `trainers` do Storage.
- Qualquer pessoa pode ver tudo; só quem está na tabela `admins` grava (RLS).
- **Não há cadastro aberto**: um gatilho no banco recusa contas criadas pelo Auth. Para criar outra conta de admin, insira o usuário pelo SQL Editor do Supabase e adicione o id em `public.admins`.
- Pontos do ranking (padrão, ajustável por torneio): campeão +10, vice +6, 3º +3, +1 por partida vencida.
- **Temporadas** (`seasons`): o ranking é por temporada (função `ranking_for(season)`; `null` = geral). Ao abrir uma nova (menu Admin → Nova temporada), a atual fecha, o 1º vira campeão no Hall dos Mestres e os torneios ainda em inscrições passam para a nova.
- **Times**: `tournament_participants.team` guarda até 6 Pokémon por treinador em cada torneio. O Montador de time (`/team?t=a,b,c`) gera um link que o admin cola na tela do time.
- **Ao vivo**: `matches`, `tournaments`, `tournament_participants` e `seasons` estão na publicação `supabase_realtime`; as páginas se atualizam sozinhas.
- **Avisos no Discord**: gatilhos no banco (`pg_net`) mandam resultado, início e campeão para o webhook configurado em Admin → Avisos no Discord (guardado em `private.settings`, só o admin lê).
- **Backup**: Admin → Baixar backup exporta todas as tabelas da Arena em JSON.
- Conquistas e confronto direto (`/versus?a=&b=`) são calculados no navegador a partir das partidas.

## Prévias de link e app

- `middleware.ts` (Routing Middleware da Vercel) responde aos robôs de prévia (WhatsApp, Discord…) com título, descrição e imagem de torneios, treinadores, ranking, confrontos e times. Gente de verdade recebe o site normal.
- `api/og.ts` desenha a imagem 1200×630 com `@vercel/og`.
- `public/manifest.webmanifest` + `public/sw.js`: o site pode ser instalado como app e abre o guia offline. O Supabase não passa pelo cache.

## Publicar na Vercel

1. Importe o repositório na Vercel (framework Vite; o `vercel.json` já configura saída e rotas).
2. Em **Settings → Environment Variables**, cadastre `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
3. No Supabase, em **Authentication → URL Configuration**, coloque o domínio da Vercel como Site URL.
4. Em **Settings → Actions → General → Workflow permissions** do GitHub, marque **Read and write permissions**, para o robô diário conseguir commitar os dados novos (cada commit gera um deploy novo na Vercel).

## Gerar os dados

Precisa só de Node 18+.

```bash
node scripts/build-data.mjs
```

Por padrão o script usa o modpack **COBBLEVERSE** do Modrinth, sem precisar ter nada instalado:

1. Consulta a API pública do Modrinth e baixa o `.mrpack` da versão mais recente.
2. Lê a lista de mods do pack e baixa o jar do Cobblemon e os addons ligados a Pokémon (Mega Showdown, Zamega, LumyMon etc.).
3. Pega os datapacks e as configurações que vêm dentro do pack.
4. Empilha tudo na mesma ordem do jogo (Cobblemon → addons → datapacks → resourcepacks) e aplica os `species_additions`.
5. Exporta os modelos 3D e texturas, renderiza um ícone por Pokémon e monta a lista de estruturas com os itens que as localizam.

Os downloads ficam em `.cache/dl/`, então as próximas execuções são rápidas.

Variáveis opcionais:

- `PACK_VERSION=1.8.0` usa outra versão do modpack.
- `MODRINTH_PACK=outro-slug` usa outro modpack do Modrinth.
- `MOD_FILTER=regex` escolhe quais mods do pack ler (o padrão pega os que têm cobble/mon/mega/poke… no nome).
- `SKIP_LOOKS=1` pula modelos e ícones (build mais rápido).
- `PUBLIC_ASSETS=1` usa só a arte cuja licença já permite redistribuir.
- `ASSET_EXTRA_LAYERS=regex` junto com `PUBLIC_ASSETS=1`, inclui também essas camadas (só com autorização do autor).
- `DATA_SOURCE=gitlab` usa só o Cobblemon puro, direto do [repositório público](https://gitlab.com/cable-mc/cobblemon) (com `COBBLEMON_REF=main` ou outra tag). Nesse modo é preciso ter o git instalado.

## Aviso e licenças

Site de fã, sem vínculo com o Cobblemon, a Nintendo, a Game Freak ou a The Pokémon Company.

O build usa a arte de todos os packs do modpack. A arte do AllTheMons, do LumyMon e dos resourcepacks do COBBLEVERSE é usada com autorização dos autores. Para gerar uma versão sem esses packs, rode o build com `PUBLIC_ASSETS=1`: aí ele só copia modelos, texturas e ícones de mods cuja licença permite redistribuir (lista em `scripts/lib/licenses.mjs`):

| Origem | Licença dos assets |
| --- | --- |
| [Cobblemon](https://gitlab.com/cable-mc/cobblemon) | CC BY 3.0 |
| [Mega Showdown](https://modrinth.com/mod/cobblemon-mega-showdown) e ZA Mega | CC BY-NC-SA 4.0 ([licença](https://github.com/yajatkaul/CobblemonMegaShowdown/blob/main/LICENSE.md)) |
| CobbleCuisine | MIT |
| Legendary Monuments | MPL-2.0 |

Com `PUBLIC_ASSETS=1` ficam de fora (o site mostra o sprite do [PokeAPI/sprites](https://github.com/PokeAPI/sprites) ou um ícone genérico no lugar):

- **AllTheMons**: a licença proíbe distribuir assets extraídos sem autorização por escrito.
- **LumyMon**: CC BY-NC-ND 4.0 e "não reenviar sem permissão".
- Resourcepacks de terceiros do COBBLEVERSE (Cavs, Hydro, MissingMons, MundialMons, Pokemans, FullyHisuianStarters, COBBLEVERSE RP…): sem licença que permita redistribuir.

Os dados de jogo (spawns, golpes, itens, receitas) entram normalmente; o filtro vale só para arte. Se você conseguir autorização de algum autor, inclua a camada com `PUBLIC_ASSETS=1 ASSET_EXTRA_LAYERS="ATMxMSD|LumyMon"` (regex no nome da camada).

Por causa da licença do Mega Showdown (NonCommercial), não coloque anúncios nem monetize o site.
## Aviso e licenças

Site de fã, sem vínculo com o Cobblemon, a Nintendo, a Game Freak ou a The Pokémon Company.

O build usa a arte de todos os packs do modpack. A arte do AllTheMons, do LumyMon e dos resourcepacks do COBBLEVERSE é usada com autorização dos autores. Para gerar uma versão sem esses packs, rode o build com `PUBLIC_ASSETS=1`: aí ele só copia modelos, texturas e ícones de mods cuja licença permite redistribuir (lista em `scripts/lib/licenses.mjs`):

| Origem | Licença dos assets |
| --- | --- |
| [Cobblemon](https://gitlab.com/cable-mc/cobblemon) | CC BY 3.0 |
| [Mega Showdown](https://modrinth.com/mod/cobblemon-mega-showdown) e ZA Mega | CC BY-NC-SA 4.0 ([licença](https://github.com/yajatkaul/CobblemonMegaShowdown/blob/main/LICENSE.md)) |
| CobbleCuisine | MIT |
| Legendary Monuments | MPL-2.0 |

Com `PUBLIC_ASSETS=1` ficam de fora (o site mostra o sprite do [PokeAPI/sprites](https://github.com/PokeAPI/sprites) ou um ícone genérico no lugar):

- **AllTheMons**: a licença proíbe distribuir assets extraídos sem autorização por escrito.
- **LumyMon**: CC BY-NC-ND 4.0 e "não reenviar sem permissão".
- Resourcepacks de terceiros do COBBLEVERSE (Cavs, Hydro, MissingMons, MundialMons, Pokemans, FullyHisuianStarters, COBBLEVERSE RP…): sem licença que permita redistribuir.

Os dados de jogo (spawns, golpes, itens, receitas) entram normalmente; o filtro vale só para arte. Se você conseguir autorização de algum autor, inclua a camada com `PUBLIC_ASSETS=1 ASSET_EXTRA_LAYERS="ATMxMSD|LumyMon"` (regex no nome da camada).

Por causa da licença do Mega Showdown (NonCommercial), não coloque anúncios nem monetize o site.
