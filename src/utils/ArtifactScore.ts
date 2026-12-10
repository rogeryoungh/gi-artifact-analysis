import { SubstatKey, Substats, type Artifact } from "./Artifact";
import type { MainStatKey } from "./ArtifactFields";

export const POINT_SCALE = 7.8 / 1000;
const ROLL_TIERS = [7, 8, 9, 10];
const SINGLE_OUTCOME = new Uint32Array([1]);

const mainStatSubstats: Partial<Record<MainStatKey, SubstatKey>> = {
	hp: SubstatKey.HP,
	atk: SubstatKey.ATK,
	hpPercent: SubstatKey.HP_PERCENT,
	atkPercent: SubstatKey.ATK_PERCENT,
	defPercent: SubstatKey.DEF_PERCENT,
	elementalMastery: SubstatKey.ELEMENTAL_MASTERY,
	energyRecharge: SubstatKey.ENERGY_RECHARGE,
	critRate: SubstatKey.CRIT_RATE,
	critDamage: SubstatKey.CRIT_DMG,
};

export interface ScoreDistribution {
	p20: number;
	p50: number;
	p90: number;
	basePoints: number;
	counts: Uint32Array;
	outcomes: number;
}

export function calculateScoreDistribution(
	{ level, substats }: Artifact,
	weights: readonly number[],
	mainStat?: MainStatKey,
): ScoreDistribution {
	let upgrades = Math.ceil((20 - level) / 4);
	const present: number[] = [];
	let base = 0;
	let presentKeys = 0;
	for (const { key, value, pending } of substats) {
		const weight = weights[key];
		present.push(weight);
		presentKeys |= 1 << key;
		base += Math.round(value / Substats[key].maxRoll * 10) * weight;
		// The shown roll is guaranteed at +4 and consumes that upgrade.
		if (pending) upgrades--;
	}
	const maxRollPoints = 10 * Math.max(...weights);
	if (upgrades === 0 || maxRollPoints === 0) {
		const score = base * POINT_SCALE;
		return { p20: score, p50: score, p90: score, basePoints: base, counts: SINGLE_OUTCOME, outcomes: 1 };
	}

	const initialCount = present.length;
	const unlocks = Math.min(4 - initialCount, upgrades);
	const missing: number[] = [];
	if (unlocks > 0) {
		const excluded = mainStat === undefined ? undefined : mainStatSubstats[mainStat];
		for (let key = 0; key < Substats.length; key++) {
			if (key !== excluded && !(presentKeys & (1 << key))) missing.push(weights[key]);
		}
	}
	const histogram = new Uint32Array(upgrades * maxRollPoints + 1);
	const branch = new Uint32Array(histogram.length);
	let outcomes = 0;

	function addBranch() {
		branch.fill(0);
		branch[0] = 1;
		let limit = 0;
		for (let step = 0; step < upgrades; step++) {
			const from = step < unlocks ? initialCount + step : 0;
			const to = step < unlocks ? from + 1 : present.length;
			// Descending traversal allows nonnegative score increments in place.
			for (let points = limit; points >= 0; points--) {
				const count = branch[points];
				if (count === 0) continue;
				branch[points] = 0;
				for (let i = from; i < to; i++) {
					for (const tier of ROLL_TIERS) branch[points + tier * present[i]] += count;
				}
			}
			limit += maxRollPoints;
		}
		for (let points = 0; points <= limit; points++) {
			histogram[points] += branch[points];
			outcomes += branch[points];
		}
	}

	// Every subset of unlocked substats has equally many orders and the same score distribution.
	function chooseUnlocked(start: number, remaining: number) {
		if (remaining === 0) {
			addBranch();
			return;
		}
		for (let i = start; i <= missing.length - remaining; i++) {
			present.push(missing[i]);
			chooseUnlocked(i + 1, remaining - 1);
			present.pop();
		}
	}
	chooseUnlocked(0, unlocks);

	function percentile(p: number) {
		const rank = Math.ceil(outcomes * p / 100);
		let points = 0;
		let count = histogram[0];
		while (count < rank) count += histogram[++points];
		return (base + points) * POINT_SCALE;
	}

	return {
		p20: percentile(20), p50: percentile(50), p90: percentile(90),
		basePoints: base, counts: histogram, outcomes,
	};
}

export function scoreDistributionToCurve({ basePoints, counts, outcomes }: ScoreDistribution) {
	let first = 0;
	let last = counts.length - 1;
	while (counts[first] === 0) first++;
	while (counts[last] === 0) last--;

	const bins = Math.floor((last - first) * POINT_SCALE) + 1;
	const density = new Array<number>(bins).fill(0);
	for (let points = first; points <= last; points++) {
		density[Math.floor((points - first) * POINT_SCALE)] += counts[points];
	}

	const labels = new Array<string>(bins);
	const cumulative = new Array<number>(bins);
	const minScore = (basePoints + first) * POINT_SCALE;
	let remaining = outcomes;
	for (let i = 0; i < bins; i++) {
		labels[i] = (minScore + i).toFixed(0);
		cumulative[i] = remaining / outcomes;
		remaining -= density[i];
		density[i] /= outcomes;
	}
	return { labels, density, cumulative };
}
