export const PositionName = [
	"生之花", "死之羽", "时之沙", "空之杯", "理之冠"
];

export const AttrName = [
	"攻击力", "攻击力%", "生命值", "生命值%", "防御力", "防御力%",
	"暴击率", "暴击伤害", "元素精通", "元素充能效率",
	"风元素伤害加成", "岩元素伤害加成", "雷元素伤害加成",
	"水元素伤害加成", "草元素伤害加成", "火元素伤害加成",
	"冰元素伤害加成", "物理伤害加成", "治疗加成",
];

export enum AttrEnum {
	ATK = 0,                // 攻击力
	ATK_PERCENT = 1,        // 攻击力% 
	HP = 2,                 // 生命值
	HP_PERCENT = 3,         // 生命值%
	DEF = 4,                // 防御力
	DEF_PERCENT = 5,        // 防御力%
	CRIT_RATE = 6,          // 暴击率
	CRIT_DMG = 7,           // 暴击伤害
	ELEMENTAL_MASTERY = 8,  // 元素精通
	ENERGY_RECHARGE = 9,    // 元素充能效率
	ANEMO_BONUS = 10,       // 风元素伤害加成
	GEO_BONUS = 11,         // 岩元素伤害加成
	ELECTRO_BONUS = 12,     // 雷元素伤害加成
	DENDRO_BONUS = 13,      // 草元素伤害加成
	HYDRO_BONUS = 14,       // 水元素伤害加成
	PYRO_BONUS = 15,        // 火元素伤害加成
	CRYO_BONUS = 16,        // 冰元素伤害加成
	PHYSICAL_BONUS = 17,    // 物理伤害加成
	HEALING_BONUS = 18,     // 治疗加成
}

export const AttrNameShort = [
	"攻击", "攻击%", "生命", "生命%", "防御", "防御%",
	"暴率", "暴伤", "精通", "充能"
];

export const SubAttrBasis = [
	19.45,  // 攻击力
	5.83,	  // 攻击力%
	298.75, // 生命值
	5.83, 	// 生命值%
	23.15, 	// 防御力
	7.29, 	// 防御力%
	3.89, 	// 暴击率
	7.77, 	// 暴击伤害
	23.31, 	// 元素精通
	6.48, 	// 元素充能效率
]

export enum PositionEnum {
	Flower = 0,
	Sands = 1,
	Cup = 2,
	Feather = 3,
	Head = 4
}

export interface AttrPairStr {
	key: string;
	value: string;
}

export interface AttrPair {
	key: AttrEnum;
	value: number;
}

export interface EquipmentStr {
	set: string | null;
	position: string | null;
	level: number | null;
	mainAttr: [string, string] | null;
	subAttrs: [string, string][];
}

export interface Equipment {
	setName: string | null;           // 套装名称
	position: PositionEnum | null;    // 位置名称
	level: number | null;             // 装备等级，未识别到则为 null
	mainAttr: AttrPair | null;        // 主属性（有等级时，等级上一条；否则 null）
	subAttrs: AttrPair[];             // 副属性，2~4 条（如果无等级且总数是 5，则全部算作副属性）
}

export function hasPercentValue(key: AttrEnum): boolean {
	return key !== AttrEnum.ATK && key !== AttrEnum.HP && key !== AttrEnum.DEF && key !== AttrEnum.ELEMENTAL_MASTERY;
}

export function attrToString(attr: AttrPair): string {
	const { key, value } = attr;
	const name = AttrName[key];
	const name2 = name.endsWith("%") ? name.slice(0, -1) : name;
	if (hasPercentValue(key)) {
		return `${name2} ${(value * 100).toFixed(1)}%`;
	} else {
		return `${name2} ${value}`;
	}
}

export function equipmentToString(equipment: Equipment): string {
	const ret = [];

	if (equipment.setName !== null) {
		ret.push(equipment.setName);
	}
	if (equipment.position !== null) {
		ret.push(PositionName[equipment.position]);
	}
	if (equipment.level !== null) {
		ret.push(`等级 ${equipment.level}`);
	} else {
		ret.push("等级未知");
	}
	if (equipment.mainAttr) {
		ret.push(`主属性${attrToString(equipment.mainAttr)}`);
	}
	if (equipment.subAttrs.length > 0) {
		ret.push(...equipment.subAttrs.map(attrToString));
	} else {
		ret.push("无副属性");
	}
	return ret.join("，");
}

export function equipmentToRollTenths(equipment: Equipment): number[] {
	const { subAttrs } = equipment;
	if (subAttrs.length === 0 || subAttrs.length > 4) {
		throw new Error("未能读取副词条，请重新截取完整词条区域");
	}

	const rolls = new Array<number>(SubAttrBasis.length).fill(0);
	for (const { key, value } of subAttrs) {
		const percentRate = hasPercentValue(key) ? 100 : 1;
		const tenths = Math.round(value / SubAttrBasis[key] * percentRate * 10);
		if (!Number.isFinite(tenths) || tenths <= 0 || rolls[key] !== 0) {
			throw new Error(`无法读取副词条「${AttrName[key]}」，请检查截图`);
		}
		rolls[key] = tenths;
	}
	return rolls;
}

const POINT_SCALE = 7.8 / 1000;
const ROLL_TIERS = [7, 8, 9, 10];
const SINGLE_OUTCOME = new Uint32Array([1]);

export interface ScoreDistribution {
	p20: number;
	p50: number;
	p90: number;
	basePoints: number;
	counts: Uint32Array;
	outcomes: number;
}

export function calculateScoreDistribution(level: number, rollTenths: number[], weights: number[]): ScoreDistribution {
	const upgrades = Math.ceil((20 - level) / 4);
	const present: number[] = [];
	const missing: number[] = [];
	let base = 0;
	for (let i = 0; i < rollTenths.length; i++) {
		const weight = weights[i];
		if (rollTenths[i] > 0) {
			present.push(weight);
			base += rollTenths[i] * weight;
		} else {
			missing.push(weight);
		}
	}

	const maxRollPoints = 10 * Math.max(...weights);
	if (upgrades === 0 || maxRollPoints === 0) {
		const score = base * POINT_SCALE;
		return { p20: score, p50: score, p90: score, basePoints: base, counts: SINGLE_OUTCOME, outcomes: 1 };
	}

	const initialCount = present.length;
	const unlocks = Math.min(4 - initialCount, upgrades);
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

export function scoreProbabilityAtLeast({ basePoints, counts, outcomes }: ScoreDistribution, minimum: number) {
	let accepted = 0;
	for (let points = 0; points < counts.length; points++) {
		if ((basePoints + points) * POINT_SCALE >= minimum) accepted += counts[points];
	}
	return accepted / outcomes;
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
