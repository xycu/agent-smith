import { chainModule, installedChains } from "./chains.mjs";
import { goalClass, isFailure, isObject, providerOf, trailingFailures } from "./state.mjs";

// A change is simple when the plan stays small and nothing has failed yet.
// Any failed step ends the discount for the rest of the run.
function simpleSignal(d, plan, log, meta, policy) {
  const first = chainModule(meta.chain).goalStep;
  if (d.step === first) {
    return d.template === first && goalClass(meta.goal, policy).kind === "short" && !log.some(isFailure)
      ? { simple: true, why: "short goal" }
      : { simple: false };
  }
  const S = policy.complexity.simple;
  const simple = plan.hasProgress && plan.phases >= 1 && plan.phases <= S.maxPhases &&
    plan.rows <= S.maxRows && !log.some(isFailure);
  return simple ? { simple, why: `${plan.phases} phase, ${plan.rows} rows` } : { simple: false };
}

// Lowest ladder index whose effort is at least `name` in policy.rigor.effortOrder.
// An unknown name is ignored (index 0); no entry that high gives the top index.
function effortFloorTier(policy, name) {
  const order = Array.isArray(policy.rigor?.effortOrder) ? policy.rigor.effortOrder : [];
  const want = order.indexOf(name);
  if (want < 0) return 0;
  const idx = policy.ladder.findIndex((entry) => order.indexOf(entry.effort) >= want);
  return idx < 0 ? policy.ladder.length - 1 : idx;
}

// Only ordinary steps supply the full log for chain-specific tier shifts.
export function tierFor(d, log, policy, plan, meta, level, context = null) {
  const s = policy.steps[d.step];
  const C = policy.complexity;
  let tier = s.baseTier;
  const parts = [`base ${s.baseTier}`];
  let cb = 0;
  if (C.appliesTo.includes(d.step)) {
    cb = C.phaseThresholds.filter((t) => plan.phases >= t).length;
    if (cb) { tier += cb; parts.push(`+${cb} for ${plan.phases} phases`); }
  }
  if (d.bump) { tier += d.bump; parts.push(`${d.bump > 0 ? "+" : ""}${d.bump} from ${d.bumpWhy ?? "results"}`); }
  const fails = trailingFailures(log, d.step);
  // The failure bump goes in inside settle (below), so an interactive step can count it in rungs that clear its floor.
  const failBump = fails * policy.escalation.perFailure;
  if (fails) parts.push(`+${failBump} for ${fails} failed attempt(s)`);
  const { simple, why } = simpleSignal(d, plan, log, meta, policy);
  const discount = simple ? C.simple.discount[d.step] ?? 0 : 0;
  if (discount > 0) { tier -= discount; parts.push(`-${discount} simple change (${why})`); }
  const offset = policy.rigor?.tierOffset?.[level]?.[d.step];
  const minEffort = policy.rigor?.minEffort?.[level];
  const interactive = Boolean(s.interactive || d.interactive) && typeof minEffort === "string";
  const order = Array.isArray(policy.rigor?.effortOrder) ? policy.rigor.effortOrder : [];
  const want = interactive ? order.indexOf(minEffort) : -1;
  const top = policy.ladder.length - 1;
  const floorIdx = interactive ? effortFloorTier(policy, minEffort) : 0;
  // A rung at or above the index floor whose own effort is below the floor: the effort floor never lets a step stay there.
  const belowFloor = (i) => want >= 0 && i >= floorIdx && i <= top && order.indexOf(policy.ladder[i].effort) < want;
  // The failure bump of an interactive step counts only rungs that clear its effort floor, so each failed attempt reaches
  // a rung the step can run on. A start on such a rung first moves past it at no cost. On a ladder ordered by effort no
  // rung is skipped, so this is plain addition. Returns the tier and the rung it skipped, if any.
  const addFailures = (t) => {
    if (!failBump || want < 0) return { t: t + failBump, skipped: null };
    let pos = t;
    let skipped = null;
    while (pos < top && belowFloor(pos)) { skipped = skipped ?? pos; pos++; }
    for (let k = 0; k < failBump && pos < top; k++) {
      pos++;
      while (pos < top && belowFloor(pos)) { skipped = skipped ?? pos; pos++; }
    }
    return { t: pos, skipped };
  };
  // Rigor offset, failure bump, last-code floor, clamp, then the effort floor. Returns the final tier and what it did.
  const settle = (start) => {
    const notes = [];
    let t = start;
    if (Number.isInteger(offset) && offset !== 0) { t += offset; notes.push(`${offset > 0 ? "+" : ""}${offset} rigor ${level}`); }
    const bumped = addFailures(t);
    t = bumped.t;
    if (d.floorTier !== undefined && t < d.floorTier + (d.bump || 0)) {
      t = d.floorTier + (d.bump || 0);
      notes.push(`floor at last code tier ${d.floorTier}`);
    }
    const clamped = Math.max(s.minTier ?? 0, Math.min(s.maxTier ?? policy.ladder.length - 1, t, policy.ladder.length - 1));
    if (clamped !== t) notes.push(`clamped to ${clamped}`);
    let final = clamped;
    if (interactive) {
      // Applied last, so the floor wins over maxTier and over every discount.
      if (final < floorIdx) final = floorIdx;
      notes.push(`floor ${minEffort} (tier ${floorIdx})`);
      // The ladder need not be ordered by effort, so the index floor alone can leave the step on a rung whose own
      // effort is below the floor. Move up past such rungs; an effort name missing from effortOrder counts as below.
      if (want >= 0) {
        const landed = final;
        while (final < top && order.indexOf(policy.ladder[final].effort) < want) final++;
        if (final !== landed) notes.push(`skips ${policy.ladder[landed].effort} rung (tier ${final})`);
        else if (bumped.skipped !== null && final === t) notes.push(`skips ${policy.ladder[bumped.skipped].effort} rung (tier ${final})`);
      }
    }
    return { final, notes };
  };
  // The cheaper first attempt of an isolated run (a failed one is rolled back): the retry pays the failure bump on the base.
  const drop = firstAttemptDrop(d, log, policy, meta, fails, discount, tier);
  tier -= drop;
  // The score shift goes in before settle, so the clamp and, for interactive steps, the effort floor bound it.
  // The first-attempt drop counts as a discount for its guards: no down shift stacks on it.
  const shifted = context ? chainModule(meta.chain).tierShift(d, policy, context.log, {
    riskClear: context.riskClear, failed: log.some(isFailure), discount: discount > 0 || drop > 0, phaseBump: cb > 0,
  }) : { applies: false, shift: 0 };
  if (shifted.applies && shifted.shift !== 0) tier += shifted.shift;
  const settled = settle(tier);
  // Measured like the saved discount, net of the score shift: a drop that the clamp or the floor absorbed, or that an up
  // shift cancelled, is no cheaper attempt, so its failure counts for rigor and budget like any other.
  const applied = shifted.applies ? shifted.shift : 0;
  const survived = drop > 0 && settled.final < settle(tier + drop).final;
  const cheap = survived && settled.final < settle(tier + drop - applied).final;
  if (drop > 0) {
    parts.push(cheap ? `-${drop} first attempt`
      : survived ? `-${drop} first attempt not applied (cancelled by the score shift)`
        : `-${drop} first attempt not applied (clamp or floor)`);
  }
  let scoreEntry;
  if (shifted.applies && shifted.shift !== 0) {
    // The effective shift is measured like the saved discount: the final tier with and without it.
    const effective = settled.final - settle(tier - shifted.shift).final;
    const sign = shifted.shift > 0 ? "+" : "";
    parts.push(effective ? `${sign}${shifted.shift} score (${shifted.why})` : `${sign}${shifted.shift} score not applied (clamp or floor)`);
    scoreEntry = { sum: shifted.sum, value: shifted.value, shift: shifted.shift, effective };
  }
  parts.push(...settled.notes);
  // A discount that the clamp, the offset or the floor absorbed is no saving, so the report does not claim it.
  const saved = discount > 0 && settled.final < settle(tier + discount).final;
  return { tier: settled.final, fails, simple: saved, cheap, tierWhy: parts.join(", "), scoreShift: scoreEntry };
}

// The tier drop of a first attempt (escalation.firstAttempt), or 0. Only in an isolated run, for a listed template, when
// the step has no earlier failed entry and no trailing failure, and neither the simple-change discount nor the discount
// for a clean plan review (a negative bump) applies. `fromRungs` lists the ladder rungs a drop may start from; null means
// any. A `drop` that is not a positive integer, or a block of another shape, turns it off.
function firstAttemptDrop(d, log, policy, meta, fails, discount, tier) {
  const cfg = policy.escalation?.firstAttempt;
  if (meta.isolated !== true || !isObject(cfg) || !Number.isInteger(cfg.drop) || cfg.drop <= 0) return 0;
  if (!Array.isArray(cfg.templates) || !cfg.templates.includes(d.template ?? d.step)) return 0;
  if (fails !== 0 || discount > 0 || d.bump < 0 || log.some((e) => e.step === d.step && isFailure(e))) return 0;
  if (cfg.fromRungs != null) {
    const rung = policy.ladder[tier];
    const listed = Array.isArray(cfg.fromRungs) && rung && cfg.fromRungs.some((r) =>
      providerOf(r) === providerOf(rung) && r?.model === rung.model && r?.effort === rung.effort);
    if (!listed) return 0;
  }
  return cfg.drop;
}

// Every {name} the router fills in a prompt: the `vars` of route.mjs plus `workdir` of the worktree rules. promptProblem
// halts on any other name; render() uses the same pattern.
export const PROMPT_PLACEHOLDERS = [
  "id", "goal", "verdict", "artifacts", "authority", "phase", "lastPhase", "retry", "uncommitted", "failure",
  "unproven", "browserRows", "evidence", "lessonMax", "lessonChars", "findings", "workdir",
];

// The merged policy may name a template from any installed skill.
export function narrowPlaceholders() {
  const narrow = { worktree: ["workdir"], suffix: [] };
  for (const mod of installedChains()) Object.assign(narrow, mod.placeholders);
  return narrow;
}

export function render(tpl, vars) {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}
