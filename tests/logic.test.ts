import { describe, expect, it } from "vitest";
import {
  seedOrder, buildBracket, buildLeague, standings, repechagePlan, repechageCounts, repBracketSize, usesRepechage, buildOpening,
  avoidRematches, knockoutSlots, bracketEditError, teamIssues, usageCounts, rivalries, nemesis, victim, predictionTable, typeWinRates,
  drawGroups, draftSteps, draftView, winStreaks, medalTable, perfectRuns, leaders, opponents, seasonRecap,
  type Match, type Tournament, type Participant, type BracketEdit, type RuleMon, type DraftAction,
} from "../src/arena/logic";

let seq = 0;
/** Partida decidida (ou não, sem vencedor). */
function mk(a: string, b: string, winner: string | null, extra: Partial<Match> = {}): Match {
  const aw = winner === a, bw = winner === b;
  return { id: `m${++seq}`, tournament_id: "t", round: 1, slot: 0, a_id: a, b_id: b, a_score: aw ? 1 : 0, b_score: bw ? 1 : 0, winner_id: winner, is_bye: false, played_at: null, stage: "main", group_no: 0, scheduled_at: null, reminded: false, walkover: false, ...extra };
}
const asMatches = (ms: Omit<Match, "id" | "played_at" | "scheduled_at" | "reminded" | "walkover">[]) => ms.map((m, i) => ({ ...m, id: `n${i}`, played_at: null, scheduled_at: null, reminded: false, walkover: false }) as Match);

describe("chaveamento", () => {
  it("ordem de sementes: 1 só pega 2 na final", () => {
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    expect(seedOrder(4)).toEqual([1, 4, 2, 3]);
  });

  it("5 jogadores: chave de 8 com 3 folgas que já avançam, e disputa de 3º", () => {
    const ms = buildBracket("t", ["p1", "p2", "p3", "p4", "p5"]);
    const r1 = ms.filter((m) => m.round === 1);
    expect(r1).toHaveLength(4);
    expect(r1.filter((m) => m.is_bye)).toHaveLength(3);
    for (const m of r1.filter((x) => x.is_bye)) expect(m.winner_id).toBeTruthy();
    const r2 = ms.filter((m) => m.round === 2);
    expect(r2.flatMap((m) => [m.a_id, m.b_id]).filter(Boolean)).toHaveLength(3); // as 3 folgas já estão na rodada 2
    expect(ms.filter((m) => m.round === 3)).toHaveLength(2); // final + 3º lugar
  });

  it("2 jogadores: só a final, sem 3º lugar", () => {
    const ms = buildBracket("t", ["a", "b"]);
    expect(ms).toHaveLength(1);
    expect(ms[0].a_id).toBe("a");
    expect(ms[0].b_id).toBe("b");
  });
});

describe("pontos corridos", () => {
  it.each([3, 4, 5, 6, 7])("%i jogadores: todos se enfrentam uma vez", (n) => {
    const ps = Array.from({ length: n }, (_, i) => `p${i}`);
    const ms = buildLeague("t", ps);
    expect(ms).toHaveLength((n * (n - 1)) / 2);
    const pairs = new Set(ms.map((m) => [m.a_id, m.b_id].sort().join("-")));
    expect(pairs.size).toBe(ms.length);
    expect(ms.every((m) => m.a_id !== m.b_id)).toBe(true);
  });

  it("empate de 2 em pontos: vale o confronto direto", () => {
    // A e B com 6 pontos; B tem saldo geral melhor, mas A venceu B
    const ms = [
      mk("A", "B", "A"),
      mk("B", "C", "B", { a_score: 5, b_score: 0 }),
      mk("B", "D", "B", { a_score: 5, b_score: 0 }),
      mk("A", "C", "C"),
      mk("A", "D", "A"),
      mk("C", "D", "D"),
    ];
    const t = standings(["A", "B", "C", "D"], ms);
    expect(t[0].pts).toBe(t[1].pts);
    expect(t.map((s) => s.id).slice(0, 2)).toEqual(["A", "B"]);
  });

  it("empate triplo: mini-tabela pelo saldo entre os empatados", () => {
    // A 2×0 B, B 2×1 C, C 2×1 A → 3 pts cada; saldos entre eles: A +1, C 0, B −1
    const ms = [
      mk("A", "B", "A", { a_score: 2, b_score: 0 }),
      mk("B", "C", "B", { a_score: 2, b_score: 1 }),
      mk("C", "A", "C", { a_score: 2, b_score: 1 }),
    ];
    expect(standings(["A", "B", "C"], ms).map((s) => s.id)).toEqual(["A", "C", "B"]);
  });

  it("ignora partidas sem resultado", () => {
    const t = standings(["A", "B"], [mk("A", "B", null)]);
    expect(t.every((s) => s.played === 0 && s.pts === 0)).toBe(true);
  });
});

describe("repescagem", () => {
  it("só é usada no mata-mata com nº que não é potência de 2", () => {
    const t = { format: "elimination", repechage: true } as const;
    expect(usesRepechage(t, 6)).toBe(true);
    expect(usesRepechage(t, 8)).toBe(false);
    expect(usesRepechage(t, 2)).toBe(false);
    expect(usesRepechage({ ...t, repechage: false }, 6)).toBe(false);
    expect(usesRepechage({ ...t, format: "league" } as never, 6)).toBe(false);
  });

  it("contas para 6, 7 e 10 jogadores", () => {
    expect(repBracketSize(6)).toBe(4);
    expect(repechageCounts(6)).toMatchObject({ winners: 3, pool: 3, spots: 1, size: 4 });
    expect(repechageCounts(7)).toMatchObject({ winners: 3, pool: 4, spots: 1, size: 4 });
    expect(repechageCounts(10)).toMatchObject({ winners: 5, pool: 5, spots: 3, size: 8 });
  });

  it("6 jogadores: perdedores jogam a repescagem; empate triplo vira desempate", () => {
    const ps = ["a", "b", "c", "d", "e", "f"];
    const opening = asMatches(buildOpening("t", ps)).map((m) => ({ ...m, winner_id: m.a_id, a_score: 1 }));
    let plan = repechagePlan(ps, opening);
    expect(plan.openingDone).toBe(true);
    expect(plan.winners).toEqual(["a", "c", "e"]);
    expect(plan.create).toEqual({ g: 1, players: ["b", "d", "f"] });

    // repescagem: cada um vence uma (empate triplo perfeito)
    const rep = [mk("b", "d", "b"), mk("d", "f", "d"), mk("f", "b", "f")].map((m) => ({ ...m, stage: "rep" as const, group_no: 1 }));
    plan = repechagePlan(ps, [...opening, ...rep]);
    expect(plan.qualifiers).toBeNull();
    expect(plan.create).toEqual({ g: 2, players: expect.arrayContaining(["b", "d", "f"]) });

    // desempate resolvido
    const tb = [mk("b", "d", "d"), mk("d", "f", "d"), mk("f", "b", "b")].map((m) => ({ ...m, stage: "rep" as const, group_no: 2 }));
    plan = repechagePlan(ps, [...opening, ...rep, ...tb]);
    expect(plan.qualifiers).toEqual(["d"]);
  });

  it("evita revanche da 1ª rodada na chave", () => {
    const slots = avoidRematches(["a", "b", "c", "d"], [{ a_id: "a", b_id: "b" }]);
    expect([slots[0], slots[1]].sort()).not.toEqual(["a", "b"]);
    expect([...slots].sort()).toEqual(["a", "b", "c", "d"]);
  });
});

describe("grupos", () => {
  it("sorteio por potes em zigue-zague", () => {
    const g = drawGroups(["1", "2", "3", "4"], 2, false);
    expect([g.get("1"), g.get("2"), g.get("3"), g.get("4")]).toEqual([1, 2, 2, 1]);
  });

  it("chave cruzada: 1º A × 2º B e 1º B × 2º A", () => {
    const parts: Participant[] = ["A1", "A2", "B1", "B2"].map((id) => ({ trainer_id: id, seed: null, group_no: id[0] === "A" ? 1 : 2, team: [] }));
    const ms = [mk("A1", "A2", "A1", { stage: "group", group_no: 1 }), mk("B1", "B2", "B1", { stage: "group", group_no: 2 })];
    const t = { qualifiers: 2 } as Tournament;
    expect(knockoutSlots(t, parts, ms, "cross")).toEqual(["A1", "B2", "B1", "A2"]);
  });
});

describe("editar chave", () => {
  const e: BracketEdit = { stage: "main", slots: ["a", "b", "c", "d"], pool: ["a", "b", "c", "d"], allowBye: true, locked: false };
  it("aceita uma chave válida", () => expect(bracketEditError(e, ["a", "c", "b", "d"])).toBeNull());
  it("acusa treinador repetido", () => expect(bracketEditError(e, ["a", "a", "b", "d"])).toMatch(/mais de uma/));
  it("acusa partida vazia", () => expect(bracketEditError(e, [null, null, "a", "b"])).toMatch(/vazia/));
  it("acusa quem ficou de fora", () => expect(bracketEditError(e, ["a", null, "b", "c"])).toMatch(/Falta/));
});

describe("regras de time", () => {
  const dex: Record<string, RuleMon> = {
    pikachu: { id: "pikachu", name: "Pikachu", types: ["electric"], gen: 1 },
    mewtwo: { id: "mewtwo", name: "Mewtwo", types: ["psychic"], gen: 1, labels: ["legendary"] },
    lucario: { id: "lucario", name: "Lucario", types: ["fighting", "steel"], gen: 4 },
  };
  const base = { type_restriction: [], banned_pokemon: [], ban_legends: false, allowed_gens: [] };
  it("sem regras, nada a apontar", () => expect(teamIssues(base, ["pikachu", "mewtwo", "lucario"], dex)).toEqual([]));
  it("proibidos, lendários, geração e tipo", () => {
    expect(teamIssues({ ...base, banned_pokemon: ["pikachu"] }, ["pikachu"], dex)[0].id).toBe("pikachu");
    expect(teamIssues({ ...base, ban_legends: true }, ["pikachu", "mewtwo"], dex).map((x) => x.id)).toEqual(["mewtwo"]);
    expect(teamIssues({ ...base, allowed_gens: [1] }, ["pikachu", "lucario"], dex).map((x) => x.id)).toEqual(["lucario"]);
    expect(teamIssues({ ...base, type_restriction: ["steel"] }, ["pikachu", "lucario"], dex).map((x) => x.id)).toEqual(["pikachu"]);
  });
  it("aponta repetido", () => expect(teamIssues(base, ["pikachu", "pikachu"], dex)).toHaveLength(1));
});

describe("estatísticas", () => {
  const ms = [mk("A", "B", "A"), mk("A", "B", "B"), mk("A", "B", "A"), mk("A", "C", "C"), mk("B", "C", "B")];
  it("mais usados contam um por time", () => {
    expect(usageCounts([{ team: ["x", "y"] }, { team: ["x", "x"] }])).toEqual([["x", 2], ["y", 1]]);
  });
  it("rivalidades: o par que mais jogou primeiro", () => {
    const r = rivalries(ms)[0];
    expect([r.a, r.b, r.total, r.aw, r.bw]).toEqual(["A", "B", 3, 2, 1]);
  });
  it("carrasco e freguês", () => {
    // B e C venceram A uma vez cada; A nunca venceu C, então C é o carrasco
    expect(nemesis("A", ms)).toMatchObject({ id: "C", losses: 1, wins: 0 });
    expect(victim("A", ms)).toMatchObject({ id: "B", wins: 2 });
  });
  it("vitórias por tipo", () => {
    const dex: Record<string, RuleMon> = { f: { id: "f", name: "F", types: ["fire"] }, w: { id: "w", name: "W", types: ["water"] } };
    const parts = [{ tournament_id: "t", trainer_id: "A", team: ["f"] }, { tournament_id: "t", trainer_id: "B", team: ["w"] }];
    const rates = typeWinRates([mk("A", "B", "B"), mk("A", "B", "B")], parts, dex);
    expect(rates).toEqual([{ type: "water", played: 2, wins: 2 }, { type: "fire", played: 2, wins: 0 }]);
  });
});

describe("bolão", () => {
  it("conta acertos e pendentes", () => {
    const matches = [{ id: "1", winner_id: "A" }, { id: "2", winner_id: "B" }, { id: "3", winner_id: null }];
    const preds = [
      { match_id: "1", trainer_id: "x", pick: "A" }, { match_id: "2", trainer_id: "x", pick: "B" }, { match_id: "3", trainer_id: "x", pick: "A" },
      { match_id: "1", trainer_id: "y", pick: "B" }, { match_id: "2", trainer_id: "y", pick: "B" },
      { match_id: "gone", trainer_id: "y", pick: "B" },
    ];
    expect(predictionTable(preds, matches)).toEqual([
      { id: "x", hits: 2, total: 2, pending: 1 },
      { id: "y", hits: 1, total: 2, pending: 0 },
    ]);
  });
});

describe("W.O.", () => {
  it("vale como vitória no confronto, mas fica fora das rivalidades e do carrasco", () => {
    const ms = [mk("A", "B", "A"), mk("A", "B", "B", { walkover: true })];
    expect(rivalries(ms)[0]).toMatchObject({ total: 1 });
    expect(opponents("A", ms)).toEqual([{ id: "B", wins: 1, losses: 0 }]);
    expect(nemesis("A", ms)).toBeNull();
  });
  it("anula os palpites do bolão da partida", () => {
    const m1 = mk("A", "B", "A"), m2 = mk("A", "B", "B", { walkover: true });
    const preds = [{ match_id: m1.id, trainer_id: "X", pick: "A" }, { match_id: m2.id, trainer_id: "X", pick: "A" }];
    expect(predictionTable(preds, [m1, m2])).toEqual([{ id: "X", hits: 1, total: 1, pending: 0 }]);
  });
  it("conta na sequência de vitórias", () => {
    const ms = [mk("A", "B", "A", { played_at: "2026-01-01" }), mk("A", "C", "A", { played_at: "2026-01-02", walkover: true })];
    expect(winStreaks(ms)[0]).toMatchObject({ id: "A", best: 2, current: 2 });
  });
});

describe("draft", () => {
  it("monta a ordem igual ao banco: bans alternados e picks em cobra no modo livre", () => {
    const fmt = (m: "team" | "open", b: number, p: number) => draftSteps(m, b, p).map((x) => x.s + x.k).join(",");
    expect(fmt("open", 1, 3)).toBe("aban,bban,apick,bpick,bpick,apick,apick,bpick"); // mesmo resultado do private.draft_steps
    expect(fmt("team", 2, 1)).toBe("aban,bban,aban,bban,apick,bpick");
    expect(draftSteps("team", 0, 0)).toEqual([]);
  });
  it("modo time só com bans: cada um leva o time menos o que o outro baniu", () => {
    const d = { mode: "team" as const, steps: draftSteps("team", 1, 0), actions: [{ s: "a", k: "ban", m: "x2", t: "b" }] as DraftAction[] };
    const v = draftView(d, { a: ["a1", "a2"], b: ["x1", "x2"] });
    expect(v.next).toEqual({ s: "b", k: "ban" });
    expect(v.target).toBe("a");
    expect(v.pool).toEqual(["a1", "a2"]);
    expect(v.lineup).toEqual({ a: ["a1", "a2"], b: ["x1"] });
  });
  it("modo time com escolhas: o banido sai do pool do próprio dono", () => {
    const acts: DraftAction[] = [{ s: "a", k: "ban", m: "x1", t: "b" }, { s: "b", k: "ban", m: "a1", t: "a" }];
    const v = draftView({ mode: "team", steps: draftSteps("team", 1, 2), actions: acts }, { a: ["a1", "a2", "a3"], b: ["x1", "x2", "x3"] });
    expect(v.next).toEqual({ s: "a", k: "pick" });
    expect(v.pool).toEqual(["a2", "a3"]);
    expect(v.lineup).toEqual({ a: [], b: [] });
  });
  it("modo livre: o que um pega ninguém mais pega", () => {
    const acts: DraftAction[] = [{ s: "a", k: "ban", m: "p1", t: "a" }, { s: "b", k: "ban", m: "p2", t: "b" }, { s: "a", k: "pick", m: "p3", t: "a" }];
    const v = draftView({ mode: "open", steps: draftSteps("open", 1, 2), actions: acts }, { a: [], b: [] });
    expect(v.pool).toBeNull();
    expect([...v.taken.b].sort()).toEqual(["p1", "p2", "p3"]);
    expect(v.lineup).toEqual({ a: ["p3"], b: [] });
    expect(v.next).toEqual({ s: "b", k: "pick" });
  });
  it("draft completo não tem próxima ação", () => {
    const acts: DraftAction[] = [{ s: "a", k: "ban", m: "x1", t: "b" }, { s: "b", k: "ban", m: "a1", t: "a" }];
    const v = draftView({ mode: "team", steps: draftSteps("team", 1, 0), actions: acts }, { a: ["a1", "a2"], b: ["x1", "x2"] });
    expect(v.next).toBeNull();
    expect(v.pool).toBeNull();
  });
});

describe("hall da fama", () => {
  it("sequência de vitórias: guarda a maior e a atual", () => {
    const d = (n: number) => `2026-01-${String(n).padStart(2, "0")}`;
    const ms = [mk("A", "B", "A", { played_at: d(1) }), mk("A", "C", "A", { played_at: d(2) }), mk("A", "B", "A", { played_at: d(3) }), mk("A", "C", "C", { played_at: d(4) }), mk("A", "B", "A", { played_at: d(5) })];
    const a = winStreaks(ms).find((s) => s.id === "A")!;
    expect(a).toMatchObject({ best: 3, current: 1, from: d(1), to: d(3) });
    expect(winStreaks(ms).find((s) => s.id === "C")).toMatchObject({ best: 1, current: 1 });
  });
  it("quadro de medalhas: temporada pesa mais que ouro; torneios não encerrados não contam", () => {
    const tours = [
      { status: "finished" as const, winner_id: "A", runner_up_id: "B", third_id: "C" },
      { status: "finished" as const, winner_id: "A", runner_up_id: "C", third_id: null },
      { status: "running" as const, winner_id: "B", runner_up_id: null, third_id: null },
    ];
    const seasons = [{ champion_id: "C", ends_on: "2026-01-01" }, { champion_id: "B", ends_on: null }];
    expect(medalTable(tours, seasons).map((r) => [r.id, r.seasons, r.gold, r.silver, r.bronze])).toEqual([["C", 1, 0, 1, 1], ["A", 0, 2, 0, 0], ["B", 0, 0, 1, 0]]);
  });
  it("campanha perfeita: campeão sem nenhuma derrota no torneio", () => {
    const ms = [mk("A", "B", "A", { tournament_id: "t1" }), mk("A", "C", "A", { tournament_id: "t1" }), mk("B", "C", "C", { tournament_id: "t2" }), mk("B", "C", "B", { tournament_id: "t2" })];
    const tours = [{ id: "t1", name: "T1", status: "finished" as const, winner_id: "A" }, { id: "t2", name: "T2", status: "finished" as const, winner_id: "B" }];
    expect(perfectRuns(tours, ms)).toEqual([{ tournament: "t1", name: "T1", id: "A" }]);
  });
  it("líderes: empates juntos e nada quando todos têm 0", () => {
    expect(leaders([{ v: 2 }, { v: 5 }, { v: 5 }], (r) => r.v)).toEqual({ value: 5, rows: [{ v: 5 }, { v: 5 }] });
    expect(leaders([{ v: 0 }], (r) => r.v)).toBeNull();
  });
});

describe("retrospectiva", () => {
  it("conta só a temporada pedida: vitórias, pódios, carrasco, desafios e bolão", () => {
    const tours = [
      { id: "t1", name: "Copa 1", season_id: "s1", status: "finished" as const, winner_id: "ana", runner_up_id: "bia", third_id: null },
      { id: "t2", name: "Copa 2", season_id: "s2", status: "finished" as const, winner_id: "bia", runner_up_id: "ana", third_id: null },
    ];
    const at = (n: number) => `2026-01-0${n}T10:00:00Z`;
    const matches = [
      mk("ana", "bia", "ana", { tournament_id: "t1", played_at: at(1) }),
      mk("ana", "caio", "ana", { tournament_id: "t1", played_at: at(2) }),
      mk("ana", "bia", "bia", { tournament_id: "t1", played_at: at(3) }),
      mk("ana", "bia", "ana", { tournament_id: "t1", played_at: at(4), walkover: true }),
      mk("ana", "bia", "bia", { tournament_id: "t2", played_at: at(5) }),
    ];
    const r = seasonRecap("ana", "s1", {
      tours, matches,
      parts: [{ tournament_id: "t1", trainer_id: "ana", team: ["pikachu", "eevee"] }, { tournament_id: "t2", trainer_id: "ana", team: ["pikachu"] }],
      completions: [{ challenge_id: "c1", trainer_id: "ana" }, { challenge_id: "c2", trainer_id: "ana" }],
      challenges: [{ id: "c1", season_id: "s1", points: 3 }, { id: "c2", season_id: "s2", points: 5 }],
      preds: [{ match_id: matches[1].id, trainer_id: "ana", pick: "ana" }, { match_id: matches[2].id, trainer_id: "ana", pick: "ana" }, { match_id: matches[3].id, trainer_id: "ana", pick: "ana" }],
    });
    expect(r).toMatchObject({ tournaments: 1, gold: 1, silver: 0, titles: ["Copa 1"], wins: 3, losses: 1, walkovers: 1, rate: 75, best: 2, challenges: 1, challengePts: 3, hits: 1, picks: 2 });
    expect(r.nemesis).toEqual({ id: "bia", n: 1 });
    expect(r.rival).toEqual({ id: "bia", n: 2 }); // W.O. não conta como duelo
    expect(r.topMon?.n).toBe(1);
    expect(seasonRecap("ana", null, { tours, matches, parts: [], completions: [], challenges: [], preds: [] })).toMatchObject({ wins: 3, losses: 2, gold: 1, silver: 1 });
  });
});
