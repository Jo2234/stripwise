import assert from "node:assert/strict";
import test from "node:test";
import { planCuts } from "../planner.mjs";

function verify(plan, { demand, offcuts, fresh, kerf }) {
  const pieces = plan.bins.flatMap((bin) => bin.cuts).sort((a, b) => a - b);
  assert.deepEqual(pieces, [...demand].sort((a, b) => a - b));
  assert.equal(plan.bins.filter((bin) => bin.kind === "fresh").length, plan.newStrips);
  assert.equal(new Set([...plan.bins, ...plan.spare].map((bin) => bin.id)).size, plan.newStrips + offcuts.length);
  for (const bin of [...plan.bins, ...plan.spare]) {
    assert.equal(bin.length, bin.kind === "fresh" ? fresh : offcuts[Number(bin.id.split(" ")[1]) - 1]);
    assert.equal(bin.remaining, bin.length - bin.cuts.reduce((sum, cut) => sum + cut + kerf, 0));
    assert.ok(bin.remaining >= 0);
  }
}

test("demo stock cuts 2.69 m from offcuts and saves 3 strips", () => {
  const input = { offcuts: [930, 735, 620, 450], demand: [550, 510, 440, 370, 330, 280, 210], fresh: 1000, kerf: 5 };
  const plan = planCuts(input);
  assert.equal(plan.status, "optimal");
  assert.equal(plan.newStrips, 0);
  assert.equal(plan.reusedLength, 2690);
  assert.equal(planCuts({ ...input, offcuts: [] }).newStrips, 3);
  verify(plan, input);
});

test("best-fit failure is recovered by search", () => {
  const input = { demand: [6, 5, 3, 2, 2, 2], offcuts: [], fresh: 10, kerf: 0 };
  const plan = planCuts(input);
  assert.equal(plan.status, "optimal");
  assert.equal(plan.newStrips, 2);
  verify(plan, input);
  const limited = planCuts(input, 0);
  assert.equal(limited.status, "feasible");
  assert.equal(limited.newStrips, 3);
  verify(limited, input);
});

test("overlong pieces may use offcuts and exhaust capacity", () => {
  const input = { demand: [15, 9], offcuts: [17], fresh: 10, kerf: 1 };
  const plan = planCuts(input);
  assert.equal(plan.newStrips, 1);
  verify(plan, input);
  assert.equal(planCuts({ ...input, demand: [15, 15] }).status, "infeasible");
  assert.equal(planCuts({ ...input, demand: [15, 15] }, 0).status, "unresolved");
});

test("invalid dimensions and oversized pieces are reported", () => {
  const input = { demand: [5], offcuts: [], fresh: 10, kerf: 0 };
  for (const invalid of [{ demand: [] }, { demand: [10], kerf: 1 }, { fresh: 2.5 }, { offcuts: [-2] }, { kerf: -1 }, { offcuts: Array(25).fill(1) }]) {
    assert.throws(() => planCuts({ ...input, ...invalid }), RangeError);
  }
});

function exhaustive(jobs, capacities, fresh, index = 0) {
  if (index === jobs.length) return 0;
  const size = jobs[index];
  let result = Infinity;
  for (let i = 0; i < capacities.length; ++i) {
    if (size <= capacities[i]) {
      capacities[i] -= size;
      result = Math.min(result, exhaustive(jobs, capacities, fresh, index + 1));
      capacities[i] += size;
    }
  }
  if (size <= fresh) {
    result = Math.min(result, 1 + exhaustive(jobs, [...capacities, fresh - size], fresh, index + 1));
  }
  return result;
}

test("300 seeded inputs agree with feasibility checks and an independent exhaustive oracle", () => {
  let seed = 19;
  function random(max) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * max);
  }
  for (let iteration = 0; iteration < 300; ++iteration) {
    const input = {
      demand: Array.from({ length: 1 + random(6) }, () => 1 + random(7)),
      offcuts: Array.from({ length: random(4) }, () => 1 + random(12)),
      fresh: 2 + random(12),
      kerf: random(3),
    };
    if (Math.max(...input.demand) + input.kerf > Math.max(input.fresh, ...input.offcuts)) {
      assert.throws(() => planCuts(input), /exceeds every strip/);
      continue;
    }
    const expected = exhaustive(input.demand.map((length) => length + input.kerf), [...input.offcuts], input.fresh);
    const result = planCuts(input);
    if (expected === Infinity) assert.equal(result.status, "infeasible");
    else {
      assert.equal(result.status, "optimal");
      assert.equal(result.newStrips, expected);
      verify(result, input);
    }
  }
});
