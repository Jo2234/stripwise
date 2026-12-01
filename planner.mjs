export const MAX_PIECES = 24;
export const MAX_OFFCUTS = 24;
export const MAX_LENGTH = 100_000;

// Charge one full kerf per piece, including a piece that finishes a strip.
export function planCuts({ demand, offcuts, fresh, kerf }, searchLimit = 60_000) {
  if (!Number.isSafeInteger(kerf) || kerf < 0 || kerf > 100) {
    throw new RangeError("Kerf must be a whole number from 0 to 100 mm.");
  }
  if (!Array.isArray(demand) || !demand.length || demand.length > MAX_PIECES) {
    throw new RangeError(`Enter 1 to ${MAX_PIECES} requested pieces.`);
  }
  if (!Array.isArray(offcuts) || offcuts.length > MAX_OFFCUTS) {
    throw new RangeError(`Enter up to ${MAX_OFFCUTS} offcuts.`);
  }
  const validLength = (length) => Number.isSafeInteger(length) && length >= 1 && length <= MAX_LENGTH;
  if (![...demand, ...offcuts, fresh].every(validLength)) {
    throw new RangeError("Lengths must be whole numbers from 1 to 100,000 mm.");
  }

  const jobs = [...demand].sort((a, b) => b - a);
  const maxPiece = Math.max(fresh, ...offcuts) - kerf;
  if (jobs[0] > maxPiece) throw new RangeError(`The ${jobs[0]} mm piece plus kerf exceeds every strip.`);

  const existing = offcuts.map((length, i) => ({
    id: `Offcut ${i + 1}`, kind: "offcut", length, remaining: length, cuts: [],
  }));
  function newStrip(number) {
    return { id: `New strip ${number}`, kind: "fresh", length: fresh, remaining: fresh, cuts: [] };
  }
  const bins = existing.map((bin) => ({ ...bin, cuts: [] }));
  const snapshot = (list) => list.map((bin) => ({ ...bin, cuts: [...bin.cuts] }));
  function put(bin, job) {
    bin.remaining -= job + kerf;
    bin.cuts.push(job);
  }
  function remove(bin, job) {
    bin.remaining += job + kerf;
    bin.cuts.pop();
  }
  const greedy = snapshot(bins);
  let bestCount = 0;
  let best;
  for (const job of jobs) {
    const capacity = job + kerf;
    const candidates = greedy.filter((bin) => bin.remaining >= capacity);
    candidates.sort((a, b) => a.remaining - b.remaining);
    if (candidates.length) {
      put(candidates[0], job);
    } else if (capacity <= fresh) {
      const bin = newStrip(++bestCount);
      put(bin, job);
      greedy.push(bin);
    } else {
      bestCount = Infinity;
      break;
    }
  }
  if (Number.isFinite(bestCount)) best = greedy;

  const demandRemaining = [0];
  for (let i = jobs.length - 1; i >= 0; i--) {
    demandRemaining.unshift(demandRemaining[0] + jobs[i] + kerf);
  }

  const visited = new Set();
  let states = 0;
  let capped = false;
  function search(depth, bought) {
    if (capped || bought >= bestCount) return;
    const remainingCapacity = bins.reduce((total, bin) => total + bin.remaining, 0);
    const shortfall = Math.max(0, demandRemaining[depth] - remainingCapacity);
    if (bought + Math.ceil(shortfall / fresh) >= bestCount) return;
    if (depth === jobs.length) {
      bestCount = bought;
      best = snapshot(bins);
      return;
    }

    const signature = `${depth}|${bought}|${bins.map((bin) => bin.remaining).sort((a, b) => a - b).join(",")}`;
    if (visited.has(signature)) return;
    if (states >= searchLimit) {
      capped = true;
      return;
    }
    visited.add(signature);
    states++;
    const job = jobs[depth];
    const available = bins.filter((bin) => bin.remaining >= job + kerf);
    available.sort((a, b) => a.remaining - b.remaining);
    let previousCapacity = -1;
    for (const bin of available) {
      if (bin.remaining === previousCapacity) continue;
      previousCapacity = bin.remaining;
      put(bin, job);
      search(depth + 1, bought);
      remove(bin, job);
    }
    if (job + kerf <= fresh && bought + 1 < bestCount && !capped) {
      const bin = newStrip(bought + 1);
      put(bin, job);
      bins.push(bin);
      search(depth + 1, bought + 1);
      bins.pop();
    }
  }

  search(0, 0);
  if (!best) {
    return { status: capped ? "unresolved" : "infeasible", states };
  }
  return {
    status: capped ? "feasible" : "optimal",
    states,
    newStrips: bestCount,
    offcutPieces: best.filter((bin) => bin.kind === "offcut").flatMap((bin) => bin.cuts).length,
    reusedLength: best.filter((bin) => bin.kind === "offcut").flatMap((bin) => bin.cuts)
      .reduce((total, length) => total + length, 0),
    bins: best.filter((bin) => bin.cuts.length),
    spare: best.filter((bin) => !bin.cuts.length),
  };
}
