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

export const SUBSTAT_ACTIVATION_LEVEL = 4;

export interface Substat {
	readonly key: SubstatKey;
	// 百分比副词条用百分点存储，例如 5.8% 存为 5.8。
	readonly value: number;
	readonly pending?: true;
}

export interface Artifact {
	readonly level: number;
	readonly substats: readonly [Substat, ...Substat[]];
}

interface ArtifactDraft {
	readonly level?: number;
	readonly substats: readonly Partial<Substat>[];
}

export function validateArtifact({ level, substats }: ArtifactDraft): { artifact: Artifact } | { error: string } {
	if (level === undefined || !Number.isInteger(level) || level < 0 || level > 20) {
		return { error: "强化等级须为 0 到 20 的整数" };
	}
	if (!substats.length || substats.length > 4) return { error: "请填写 1 到 4 条副词条" };

	let seen = 0;
	let pendingCount = 0;
	for (const { key, value, pending } of substats) {
		if (key === undefined) return { error: "请选择副词条类型" };
		if (value === undefined || !Number.isFinite(value) || value <= 0) {
			return { error: `副词条「${Substats[key].shortName}」须填写大于 0 的数值` };
		}
		const bit = 1 << key;
		if (seen & bit) return { error: `副词条「${Substats[key].shortName}」重复` };
		seen |= bit;
		if (pending) pendingCount++;
	}
	if (pendingCount && (pendingCount !== 1 || substats.length !== 4 || level >= SUBSTAT_ACTIVATION_LEVEL)) {
		return { error: "待激活副词条只能是 +4 前尚未激活的第四条" };
	}
	return { artifact: { level, substats: substats as Artifact["substats"] } };
}
