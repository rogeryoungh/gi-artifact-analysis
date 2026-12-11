import { SubstatKey, Substats, type Artifact } from "./Artifact";
import type { MainStatKey } from "./ArtifactFields";

export const POINT_SCALE = 7.8 / 1000;
const SINGLE_OUTCOME = new Uint32Array([1]);
const mainStatSubstats: Partial<Record<MainStatKey, SubstatKey>> = {
	hp: SubstatKey.HP, atk: SubstatKey.ATK,
	hpPercent: SubstatKey.HP_PERCENT, atkPercent: SubstatKey.ATK_PERCENT, defPercent: SubstatKey.DEF_PERCENT,
	elementalMastery: SubstatKey.ELEMENTAL_MASTERY, energyRecharge: SubstatKey.ENERGY_RECHARGE,
	critRate: SubstatKey.CRIT_RATE, critDamage: SubstatKey.CRIT_DMG,
};
export interface ScoreDistribution {
	p20: number; p50: number; p90: number;
	basePoints: number; counts: Uint32Array; outcomes: number;
}

export function calculateScoreDistribution(
	{ level, substats }: Artifact, weights: readonly number[], mainStat?: MainStatKey,
): ScoreDistribution {
	let upgrades = Math.ceil((20 - level) / 4);
	let basePoints = 0, presentKeys = 0;
	const present = substats.map(({ key, value, pending }) => {
		presentKeys |= 1 << key;
		basePoints += Math.round(value / Substats[key].maxRoll * 10) * weights[key];
		if (pending) upgrades--; // The shown roll already consumes the +4 upgrade.
		return weights[key];
	});
	const maxRollPoints = 10 * Math.max(...weights);
	if (upgrades === 0 || maxRollPoints === 0) {
		const score = basePoints * POINT_SCALE;
		return { p20: score, p50: score, p90: score, basePoints, counts: SINGLE_OUTCOME, outcomes: 1 };
	}

	const unlocks = Math.min(4 - substats.length, upgrades);
	const excluded = mainStat === undefined ? undefined : mainStatSubstats[mainStat];
	const missing: number[] = [];
	for (let key = 0; unlocks && key < Substats.length; key++) {
		if (key !== excluded && !(presentKeys & (1 << key))) missing.push(weights[key]);
	}
	const counts = new Uint32Array(upgrades * maxRollPoints + 1);
	const branch = unlocks ? new Uint32Array(counts.length) : counts;
	function addBranches(start: number, remaining: number) {
		// Each subset has equally many unlock orders, all with the same distribution.
		if (remaining) {
			for (let i = start; i <= missing.length - remaining; i++) {
				present.push(missing[i]);
				addBranches(i + 1, remaining - 1);
				present.pop();
			}
			return;
		}
		branch[0] = 1;
		for (let step = 0; step < upgrades; step++) {
			const first = step < unlocks ? substats.length + step : 0;
			const end = step < unlocks ? first + 1 : present.length;
			const next = step + 1 === upgrades ? counts : branch;
			// Walk backwards to convolve in place; the final roll drains each unlock branch into counts.
			for (let points = step * maxRollPoints; points >= 0; points--) {
				const count = branch[points];
				if (!count) continue;
				branch[points] = 0;
				for (let i = first; i < end; i++) {
					for (let tier = 7; tier <= 10; tier++) next[points + tier * present[i]] += count;
				}
			}
		}
	}
	addBranches(0, unlocks);

	const outcomes = counts.reduce((total, count) => total + count, 0);
	let points = 0, count = counts[0];
	function nextPercentile(p: number) {
		const rank = Math.ceil(outcomes * p / 100);
		while (count < rank) count += counts[++points];
		return (basePoints + points) * POINT_SCALE;
	}
	return { p20: nextPercentile(20), p50: nextPercentile(50), p90: nextPercentile(90), basePoints, counts, outcomes };
}

export function scoreDistributionToCurve({ basePoints, counts, outcomes }: ScoreDistribution) {
	let first = 0, last = counts.length - 1;
	while (counts[first] === 0) first++;
	while (counts[last] === 0) last--;
	const bins = Math.floor((last - first) * POINT_SCALE) + 1;
	const pad = bins === 1 ? 1 : 0; // A single bin needs neighbors to show both curves.
	const density = new Array<number>(bins + 2 * pad).fill(0);
	for (let points = first; points <= last; points++) {
		density[pad + Math.floor((points - first) * POINT_SCALE)] += counts[points];
	}
	const start = Math.round((basePoints + first) * POINT_SCALE) - pad;
	const labels = new Array<number>(density.length), cumulative = new Array<number>(density.length);
	for (let i = 0, remaining = outcomes; i < density.length; i++) {
		labels[i] = start + i;
		cumulative[i] = remaining / outcomes;
		remaining -= density[i];
		density[i] /= outcomes;
	}
	return { labels, density, cumulative };
}
