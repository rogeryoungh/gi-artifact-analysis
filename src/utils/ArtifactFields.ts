import type { ArtifactSetName } from "./ArtifactSets";

export const MainStatNames = {
	hp: "生命值",
	atk: "攻击力",
	hpPercent: "生命值%",
	atkPercent: "攻击力%",
	defPercent: "防御力%",
	elementalMastery: "元素精通",
	energyRecharge: "元素充能效率",
	critRate: "暴击率",
	critDamage: "暴击伤害",
	healing: "治疗加成",
	physicalDamage: "物理伤害加成",
	anemoDamage: "风元素伤害加成",
	geoDamage: "岩元素伤害加成",
	electroDamage: "雷元素伤害加成",
	dendroDamage: "草元素伤害加成",
	hydroDamage: "水元素伤害加成",
	pyroDamage: "火元素伤害加成",
	cryoDamage: "冰元素伤害加成",
} as const;

export type MainStatKey = keyof typeof MainStatNames;

const sharedMainStats = ["hpPercent", "atkPercent", "defPercent", "elementalMastery"] as const;

export const ArtifactSlots = {
	flower: { label: "生之花", mainStats: ["hp"] },
	feather: { label: "死之羽", mainStats: ["atk"] },
	sands: { label: "时之沙", mainStats: [...sharedMainStats, "energyRecharge"] },
	goblet: {
		label: "空之杯",
		mainStats: [
			...sharedMainStats, "physicalDamage", "anemoDamage", "geoDamage", "electroDamage",
			"dendroDamage", "hydroDamage", "pyroDamage", "cryoDamage",
		],
	},
	circlet: { label: "理之冠", mainStats: [...sharedMainStats, "critRate", "critDamage", "healing"] },
} as const satisfies Record<string, { label: string; mainStats: readonly MainStatKey[] }>;

export type ArtifactSlot = keyof typeof ArtifactSlots;

export const ArtifactSlotOptions = (Object.keys(ArtifactSlots) as ArtifactSlot[]).map(value => ({
	label: ArtifactSlots[value].label,
	value,
}));

const mainStatItems = Object.fromEntries(ArtifactSlotOptions.map(({ value: slot }) => [
	slot,
	ArtifactSlots[slot].mainStats.map(value => ({ label: MainStatNames[value], value })),
])) as Record<ArtifactSlot, { label: string; value: MainStatKey }[]>;

export function mainStatOptions(slot?: ArtifactSlot) {
	return slot ? mainStatItems[slot] : [];
}

export function mainStatForSlot(slot: ArtifactSlot, previous?: MainStatKey) {
	const allowed: readonly MainStatKey[] = ArtifactSlots[slot].mainStats;
	return allowed.length === 1 ? allowed[0] : previous && allowed.includes(previous) ? previous : undefined;
}

export interface ArtifactFieldSelection {
	readonly setName?: ArtifactSetName;
	readonly slot?: ArtifactSlot;
	readonly mainStat?: MainStatKey;
}
