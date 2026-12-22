# CobbleDex

Site estático (HTML + CSS + JavaScript puro), em português e inglês, com Pokédex (com os modelos 3D animados do jogo), spawns, estruturas e como localizá-las, golpes, habilidades, itens, frutas, fósseis, naturezas, tabela de tipos e dúvidas frequentes do modpack **COBBLEVERSE** (Cobblemon). Os dados são extraídos automaticamente dos arquivos do modpack no Modrinth e convertidos em JSON por um script.

Não precisa de servidor, banco de dados nem build de frontend: o GitHub Pages serve tudo direto.

## Estrutura

```
index.html               página única (roteamento por #hash)
assets/css/style.css     visual
assets/js/app.js         roteador, barra lateral e busca global
assets/js/i18n.js        textos em PT/EN (o botão PT/EN fica no topo)
assets/js/ui.js          utilitários e o select personalizado
assets/js/data.js        carrega os JSON de data/ (com cache)
assets/js/format.js      traduz regras de spawn e evolução
assets/js/model-core.js  monta modelos Bedrock e animações (usado no build e no navegador)
assets/js/viewer.js      visualizador 3D (three.js via CDN)
assets/js/views/*.js     uma tela por arquivo
data/                    JSON gerados, modelos e texturas (não editar à mão)
img/icons/               ícones renderizados dos modelos do jogo (gerados)
img/items/               ícones dos itens extraídos das texturas dos mods (gerados)
scripts/build-data.mjs   gera data/ a partir do modpack (ou do Cobblemon puro)
scripts/lib/sources.mjs  leitor de zip, camadas e download do Modrinth
.github/workflows/       atualiza data/ todo dia (só commita se mudou)
```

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

## Rodar localmente

Os módulos JS e o `fetch` não funcionam abrindo o arquivo direto (`file://`). Suba um servidor qualquer:

```bash
npx serve .
# ou
python -m http.server 8080
```

## Publicar no GitHub Pages

1. Crie um repositório e envie estes arquivos (incluindo a pasta `data/`).
2. Em **Settings → Pages**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.
3. Em **Settings → Actions → General → Workflow permissions**, marque **Read and write permissions**, para o robô diário conseguir commitar os dados novos.
4. Para atualizar na hora: aba **Actions → Atualizar dados do COBBLEVERSE → Run workflow**.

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
