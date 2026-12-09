export enum SubstatKey {
	ATK,
	ATK_PERCENT,
	HP,
	HP_PERCENT,
	DEF,
	DEF_PERCENT,
	CRIT_RATE,
	CRIT_DMG,
	ELEMENTAL_MASTERY,
	ENERGY_RECHARGE,
}

export const Substats = [
	{ name: "攻击力", shortName: "攻击", percent: false, maxRoll: 19.45 },
	{ name: "攻击力", shortName: "攻击%", percent: true, maxRoll: 5.83 },
	{ name: "生命值", shortName: "生命", percent: false, maxRoll: 298.75 },
	{ name: "生命值", shortName: "生命%", percent: true, maxRoll: 5.83 },
	{ name: "防御力", shortName: "防御", percent: false, maxRoll: 23.15 },
	{ name: "防御力", shortName: "防御%", percent: true, maxRoll: 7.29 },
	{ name: "暴击率", shortName: "暴率", percent: true, maxRoll: 3.89 },
	{ name: "暴击伤害", shortName: "暴伤", percent: true, maxRoll: 7.77 },
	{ name: "元素精通", shortName: "精通", percent: false, maxRoll: 23.31 },
	{ name: "元素充能效率", shortName: "充能", percent: true, maxRoll: 6.48 },
] as const;

export interface Substat {
	readonly key: SubstatKey;
	// 百分比副词条用百分点存储，例如 5.8% 存为 5.8。
	readonly value: number;
}

export interface Artifact {
	readonly level: number;
	readonly substats: readonly [Substat, ...Substat[]];
}

export function formatArtifact({ level, substats }: Artifact): string {
	let description = `等级 ${level}`;
	for (const { key, value } of substats) {
		const { name, percent } = Substats[key];
		description += `，${name} ${percent ? `${value.toFixed(1)}%` : value}`;
	}
	return description;
}
