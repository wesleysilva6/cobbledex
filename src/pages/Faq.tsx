import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getMisc, getMeta, useAsync, type Any, type Meta } from "../lib/data";
import { t, tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { bucketName, norm, PageHead, Field, SearchInput, PageLoading, ErrorBox } from "../lib/ui";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const pct = (obj?: Record<string, number>) => (obj ? Object.entries(obj).map(([k, v]) => `<li><b>${esc(bucketName(k))}</b>: ${v}%</li>`).join("") : "");

/** Perguntas e respostas (HTML montado com textos do site e valores escapados). */
function questions(misc: Any, meta: Meta): [string, string][] {
  const cfg = misc.spawnConfig || {};
  const pack = meta.kind === "modrinth";
  const Q: [string, string][] = [
    [tr("Como descubro em qual bioma estou?", "How do I find out which biome I'm in?"),
      tr(`<p>No Minecraft Java, aperte <kbd>F3</kbd>: a linha <i>Biome</i> mostra o bioma (ex.: <span class="mono">minecraft:cherry_grove</span>). Depois abra <a href="/spawns">Onde encontrar</a> e escolha esse bioma.</p>`,
        `<p>In Minecraft Java, press <kbd>F3</kbd>: the <i>Biome</i> line shows it (e.g. <span class="mono">minecraft:cherry_grove</span>). Then open <a href="/spawns">Where to find</a> and pick that biome.</p>`)],
    [tr("Como acho ginásios, torres de lendários e outras estruturas?", "How do I find gyms, legendary towers and other structures?"),
      tr(`<p>O modpack traz <b>itens localizadores</b> (radares, pedras de ginásio e similares, do LumyMon): segure ou use o item e ele aponta para a estrutura mais próxima, como uma bússola. Cartógrafos de cada região também vendem <b>mapas de exploração</b>.</p>
          <p>Em <a href="/structures">Estruturas</a> cada página mostra o item certo, a receita, a troca com o cartógrafo, os biomas onde gera e os Pokémon que nascem lá. Com permissão de operador, <span class="mono">/locate structure &lt;id&gt;</span> também funciona.</p>`,
        `<p>The modpack has <b>locator items</b> (radars, gym stones and the like, from LumyMon): hold or use the item and it points to the nearest structure, like a compass. Each region's cartographer also sells <b>exploration maps</b>.</p>
          <p>In <a href="/structures">Structures</a> each page shows the right item, its recipe, the cartographer trade, the biomes where it generates and the Pokémon that spawn there. With operator permission, <span class="mono">/locate structure &lt;id&gt;</span> works too.</p>`)],
    [tr("O que significam Comum, Incomum, Raro e Ultra-raro?", "What do Common, Uncommon, Rare and Ultra-rare mean?"),
      tr(`<p>Cada spawn pertence a um grupo de raridade. Primeiro o jogo sorteia o grupo e depois um Pokémon dentro dele, usando o <b>peso</b> de cada regra. Chances de cada grupo no spawn normal do mundo:</p>`,
        `<p>Every spawn belongs to a rarity bucket. The game first rolls the bucket, then a Pokémon inside it using each rule's <b>weight</b>. Chances of each bucket for normal world spawns:</p>`)
      + `<ul>${pct(cfg.worldBuckets)}</ul>`
      + (cfg.fishingBuckets ? tr(`<p>Na <b>pesca</b>, com <b>Poké Snack</b> e em habitats ativados as chances mudam:</p>`, `<p>When <b>fishing</b>, with a <b>Poké Snack</b> and in activated habitats the chances change:</p>`) + `<ul>${pct(cfg.fishingBuckets)}</ul>` : "")
      + `<p class="muted">${tr("Valores da configuração do modpack. Servidores podem mudar.", "Values from the modpack config. Servers may change them.")}</p>`],
    [tr("O que é o “peso” de um spawn?", "What is a spawn's “weight”?"),
      tr(`<p>É a chance relativa dentro do mesmo grupo de raridade. Peso 10 aparece duas vezes mais que peso 5, se ambos puderem nascer ali naquela hora. Alguns spawns têm <b>multiplicadores</b> (ex.: ×5 durante tempestade).</p>`,
        `<p>It's the relative chance inside the same rarity bucket. Weight 10 shows up twice as often as weight 5, if both can spawn there at that time. Some spawns have <b>multipliers</b> (e.g. ×5 during a thunderstorm).</p>`)],
    [tr("Por que não encontro um Pokémon mesmo estando no bioma certo?", "Why can't I find a Pokémon even in the right biome?"),
      tr(`<ul>
        <li>Veja as <b>condições</b> na aba “Onde encontrar” do Pokémon: horário, luz, céu aberto, altura (Y), chuva e fase da lua.</li>
        <li>Alguns só aparecem em <b>estruturas</b> (veja <a href="/structures">Estruturas</a>), com <b>Poké Snack</b> ou <b>pescando</b>.</li>
        <li>Ultra-raros são raros de verdade: ${cfg.worldBuckets?.["ultra-rare"] ?? "0,2"}% dos spawns do mundo.</li>
        <li>O Pokémon pode ainda <b>não estar implementado</b> ou só ser obtido por evolução.</li>
      </ul>`, `<ul>
        <li>Check the <b>conditions</b> on the Pokémon's “Where to find” tab: time, light, open sky, height (Y), rain and moon phase.</li>
        <li>Some only appear in <b>structures</b> (see <a href="/structures">Structures</a>), with a <b>Poké Snack</b> or when <b>fishing</b>.</li>
        <li>Ultra-rares really are rare: ${cfg.worldBuckets?.["ultra-rare"] ?? "0.2"}% of world spawns.</li>
        <li>The Pokémon may <b>not be implemented</b> yet, or only be obtainable by evolving.</li>
      </ul>`)],
    [tr("Como evoluo meu Pokémon?", "How do I evolve my Pokémon?"),
      tr(`<p>Abra a página do Pokémon, aba <b>Evolução</b>. Os tipos mais comuns:</p><ul>
        <li><b>Nível</b>: suba até o nível indicado (às vezes com condição extra, como horário ou bioma).</li>
        <li><b>Usar item</b>: clique com o botão direito no Pokémon segurando o item.</li>
        <li><b>Troca</b>: troque com outro jogador (às vezes segurando um item).</li>
        <li><b>Amizade</b>: aumente a amizade e suba um nível.</li>
       </ul><p>Quando a evolução fica disponível aparece um aviso e você confirma pelo menu do Pokémon.</p>`,
        `<p>Open the Pokémon's page, <b>Evolution</b> tab. The most common kinds:</p><ul>
        <li><b>Level</b>: reach the given level (sometimes with an extra condition like time or biome).</li>
        <li><b>Use item</b>: right-click the Pokémon holding the item.</li>
        <li><b>Trade</b>: trade it with another player (sometimes holding an item).</li>
        <li><b>Friendship</b>: raise friendship, then level up.</li>
       </ul><p>When the evolution is available a notice shows up and you confirm it from the Pokémon's menu.</p>`)],
    [tr("Qual é a chance de shiny?", "What are the shiny odds?"),
      pack ? tr(`<p>No <b>${esc(meta.packName)}</b> a chance é <b>1 em ${misc.shinyRate}</b> (o Cobblemon puro usa 1 em 8192). O valor fica na configuração (<span class="mono">shinyRate</span>), então um servidor pode mudar.</p>`,
        `<p>In <b>${esc(meta.packName)}</b> the odds are <b>1 in ${misc.shinyRate}</b> (plain Cobblemon uses 1 in 8192). It's in the config (<span class="mono">shinyRate</span>), so a server can change it.</p>`)
        : tr(`<p>Por padrão, <b>1 em ${misc.shinyRate ?? 8192}</b>.</p>`, `<p>By default, <b>1 in ${misc.shinyRate ?? 8192}</b>.</p>`)],
    [tr("O que é Poké Snack?", "What is a Poké Snack?"),
      tr(`<p>Um bloco que atrai Pokémon selvagens para perto. Alguns spawns só acontecem com ele (<span class="chip green">só com Poké Snack</span>), e ele usa uma tabela de raridade melhor. Use “Incluir spawns especiais” em <a href="/spawns">Onde encontrar</a>.</p>`,
        `<p>A block that lures wild Pokémon nearby. Some spawns only happen with it (<span class="chip green">Poké Snack only</span>), and it uses a better rarity table. Turn on “Include special spawns” in <a href="/spawns">Where to find</a>.</p>`)],
    [tr("Como funcionam os torneios e o ranking?", "How do tournaments and the ranking work?"),
      tr(`<p>Na seção <a href="/tournaments">Torneios</a> ficam os campeonatos entre os treinadores do servidor, em <b>mata-mata</b> (chaveamento) ou <b>pontos corridos</b> (todos contra todos), com premiação. Cada título, vice, 3º lugar e vitória soma pontos no <a href="/ranking">Ranking</a>, que mostra quem é o grande Mestre Pokémon. Só o admin cria torneios e lança resultados.</p>`,
        `<p>The <a href="/tournaments">Tournaments</a> section holds championships between the server's trainers, as <b>single elimination</b> (bracket) or <b>league</b> (round robin), with prizes. Every title, runner-up, 3rd place and win adds points to the <a href="/ranking">Ranking</a>, which shows who the great Pokémon Master is. Only the admin creates tournaments and records results.</p>`)],
    [tr("Como revivo fósseis?", "How do I revive fossils?"),
      tr(`<p>Monte a máquina de restauração de fósseis e coloque o fóssil. Veja em <a href="/fossils">Fósseis</a> qual fóssil vira cada Pokémon.</p>`, `<p>Build the fossil restoration machine and insert the fossil. See <a href="/fossils">Fossils</a> for which fossil becomes which Pokémon.</p>`)],
    [tr("Como funcionam as frutas (berries)?", "How do berries work?"),
      tr(`<p>Plante e espere crescer. Cada fruta tem tempo de crescimento, colheita, biomas preferidos e adubo favorito. Veja <a href="/berries">Frutas</a>.</p>`, `<p>Plant them and wait. Each berry has a growth time, yield, preferred biomes and favourite mulch. See <a href="/berries">Berries</a>.</p>`)],
    [tr("Para que servem as naturezas?", "What do natures do?"),
      tr(`<p>Aumentam um atributo em 10% e diminuem outro em 10%. Veja <a href="/natures">Naturezas</a>. Hortelãs (Mints) mudam o efeito.</p>`, `<p>They raise one stat by 10% and lower another by 10%. See <a href="/natures">Natures</a>. Mints change the effect.</p>`)],
    [tr("De onde vêm os dados e as imagens? Estão atualizados?", "Where do the data and images come from? Are they up to date?"),
      pack
        ? tr(`<p>Tudo é extraído automaticamente do modpack <a href="${esc(meta.packUrl)}" target="_blank" rel="noopener">${esc(meta.packName)}</a> <b>${esc(meta.packVersion)}</b> no Modrinth: o Cobblemon ${esc(meta.cobblemonVersion)}, os addons e os datapacks, na mesma ordem em que o jogo carrega. Os modelos 3D e ícones são desenhados a partir dos próprios arquivos de modelo e textura do jogo. Um robô do GitHub refaz tudo todo dia.</p>`,
            `<p>Everything is extracted automatically from the <a href="${esc(meta.packUrl)}" target="_blank" rel="noopener">${esc(meta.packName)}</a> <b>${esc(meta.packVersion)}</b> modpack on Modrinth: Cobblemon ${esc(meta.cobblemonVersion)}, the addons and the datapacks, in the same order the game loads them. The 3D models and icons are drawn from the game's own model and texture files. A GitHub bot rebuilds it every day.</p>`)
        : tr(`<p>Extraído do repositório público do Cobblemon.</p>`, `<p>Extracted from the public Cobblemon repository.</p>`)],
  ];
  return Q;
}

export default function Faq() {
  const { data, error } = useAsync(() => Promise.all([getMisc(), getMeta()]));
  const [q, setQ] = useState("");
  const nav = useNavigate();
  const list = useMemo(() => (data ? questions(data[0], data[1]).map(([qq, a]) => ({ q: qq, a, s: norm(qq + " " + a.replace(/<[^>]+>/g, " ")) })) : []), [data]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const n = norm(q);
  // links internos dentro das respostas navegam sem recarregar a página
  const onClick = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest("a");
    const href = a?.getAttribute("href");
    if (a && href?.startsWith("/") && !a.target) { e.preventDefault(); nav(href); }
  };
  return (
    <>
      <PageHead title={t("n_faq")} eyebrow={t("g_help")} />
      <div className="filter-panel"><div className="filters" style={{ margin: 0 }}><Field label={t("faq_search")}><SearchInput value={q} onChange={setQ} ph={t("faq_ph")} /></Field></div></div>
      <div onClick={onClick}>
        {list.map((x, i) => {
          const ok = !n || x.s.includes(n);
          return (
            <details key={i} className="faq" hidden={!ok} open={n ? ok : i === 0 ? true : undefined}>
              <summary><span className="plus"><Ic n="plus" /></span>{x.q}</summary>
              <div className="ans" dangerouslySetInnerHTML={{ __html: x.a }} />
            </details>
          );
        })}
      </div>
      <p className="muted section">{t("faq_more")}</p>
    </>
  );
}
