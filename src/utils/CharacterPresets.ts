import { ArtifactSlots, MainStatNames, type ArtifactSlot, type MainStatKey } from './ArtifactFields';
import type { ArtifactSetName } from './ArtifactSets';

export interface PresetRule {
  readonly slot: ArtifactSlot | 'general' | 'flowerFeather';
  readonly mainStats: readonly MainStatKey[];
  readonly weights: readonly number[];
}

type PresetRules = readonly [PresetRule, ...PresetRule[]];

export interface CharacterPreset {
  readonly id: number;
  readonly name: string;
  readonly setName: ArtifactSetName | null;
  readonly rules: PresetRules;
}

type StoredPreset = Omit<CharacterPreset, 'setName'> & Partial<Pick<CharacterPreset, 'setName'>>;
type LegacyPreset = Pick<CharacterPreset, 'id' | 'name'> & Pick<PresetRule, 'weights'>;

type MultiSlotPreset = Pick<CharacterPreset, 'id' | 'name'> & {
  rules: readonly {
    filters: readonly { slot: ArtifactSlot; mainStat: MainStatKey }[];
    weights: PresetRule['weights'];
  }[];
};

const STORAGE_KEY = 'artifact-analysis.character-presets.v4';
const SINGLE_SLOT_STORAGE_KEY = 'artifact-analysis.character-presets.v3';
const MULTI_SLOT_STORAGE_KEY = 'artifact-analysis.character-presets.v2';
const LEGACY_STORAGE_KEY = 'artifact-analysis.character-presets.v1';
const flowerFeatherSlots = ['flower', 'feather'] as const;

const stockBuilds = [
  {
    id: 2, name: '刻晴', setName: '如雷的盛怒', sands: 'atkPercent', goblet: 'electroDamage',
    weights: [0, 75, 0, 0, 0, 0, 100, 100, 75, 0],
  },
  {
    id: 3, name: '那维莱特', setName: '逐影猎人', sands: 'hpPercent', goblet: 'hydroDamage',
    weights: [0, 0, 0, 100, 0, 0, 100, 100, 0, 15],
  },
] as const;

function upgradePreset({ id, name, rules, setName }: StoredPreset): CharacterPreset {
  const stockBuild = stockBuilds.find(build => build.id === id && build.name === name);
  const { slot, weights } = rules[0];
  if (stockBuild && rules.length === 1 && slot === 'general' &&
      weights.length === stockBuild.weights.length && weights.every((value, index) => value === stockBuild.weights[index])) {
    rules = [
      { slot: 'flowerFeather', mainStats: [], weights },
      { slot: 'sands', mainStats: [stockBuild.sands], weights },
      { slot: 'goblet', mainStats: [stockBuild.goblet], weights },
      { slot: 'circlet', mainStats: ['critRate', 'critDamage'], weights },
    ];
  }
  return { id, name, rules, setName: setName === undefined ? stockBuild?.setName ?? null : setName };
}

function withGeneralRule({ id, name, weights }: LegacyPreset): CharacterPreset {
  return upgradePreset({ id, name, rules: [{ slot: 'general', mainStats: [], weights }] });
}

function splitMultiSlotRules({ id, name, rules }: MultiSlotPreset): CharacterPreset {
  const split: PresetRule[] = [];
  for (const { filters, weights } of rules) {
    if (!filters.length) {
      split.push({ slot: 'general', mainStats: [], weights });
      continue;
    }
    const bySlot = new Map<ArtifactSlot, MainStatKey[]>();
    for (const { slot, mainStat } of filters) {
      const stats = bySlot.get(slot);
      if (stats) stats.push(mainStat);
      else bySlot.set(slot, [mainStat]);
    }
    if (flowerFeatherSlots.every(slot => bySlot.has(slot))) {
      split.push({ slot: 'flowerFeather', mainStats: [], weights });
      for (const slot of flowerFeatherSlots) bySlot.delete(slot);
    }
    for (const [slot, mainStats] of bySlot) split.push({ slot, mainStats, weights });
  }
  return upgradePreset({ id, name, rules: split as [PresetRule, ...PresetRule[]] });
}

export function loadCharacterPresets(): CharacterPreset[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) {
      const presets: unknown = JSON.parse(saved);
      if (Array.isArray(presets)) return presets;
    }
    const singleSlot = localStorage.getItem(SINGLE_SLOT_STORAGE_KEY);
    if (singleSlot !== null) {
      const presets: unknown = JSON.parse(singleSlot);
      if (Array.isArray(presets)) return presets.map(upgradePreset);
    }
    const multiSlot = localStorage.getItem(MULTI_SLOT_STORAGE_KEY);
    if (multiSlot !== null) {
      const presets: unknown = JSON.parse(multiSlot);
      if (Array.isArray(presets)) return presets.map(splitMultiSlotRules);
    }
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy !== null) {
      const presets: unknown = JSON.parse(legacy);
      if (Array.isArray(presets)) return presets.map(withGeneralRule);
    }
  } catch (error) {
    console.warn('无法读取已保存的角色预设', error);
  }

  return [
    withGeneralRule({ id: 1, name: '攻击力模型', weights: [0, 100, 0, 0, 0, 0, 100, 100, 0, 0] }),
    ...stockBuilds.map(withGeneralRule),
  ];
}

export function storeCharacterPresets(presets: CharacterPreset[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
}

interface DraftRule {
  readonly slot?: PresetRule['slot'];
  readonly mainStats: PresetRule['mainStats'];
  readonly weights: PresetRule['weights'];
}

export function buildPresetRules(draft: readonly DraftRule[]): { rules: PresetRules } | { error: string } {
  if (!draft.length) return { error: '至少需要一个权重组' };

  const used = new Set<string>();
  const rules: PresetRule[] = [];
  for (const { slot, mainStats, weights } of draft) {
    const group = `权重组 ${rules.length + 1}`;
    if (!slot) return { error: `${group}：请选择部位。` };
    if (slot === 'general') {
      if (draft.length > 1) return { error: `${group}：通用权重不能与指定部位的权重组同时使用。` };
      rules.push({ slot, mainStats: [], weights: weights.slice() });
      continue;
    }

    const slots = slot === 'flowerFeather' ? flowerFeatherSlots : [slot];
    for (const artifactSlot of slots) {
      const allowed: readonly MainStatKey[] = ArtifactSlots[artifactSlot].mainStats;
      const stats = slot === 'flowerFeather' ? allowed : mainStats;
      if (!stats.length) return { error: `${group}：请选择至少一个主词条。` };
      for (const mainStat of stats) {
        if (!allowed.includes(mainStat)) return { error: `${group}：主词条不适用于所选部位。` };
        const key = `${artifactSlot}:${mainStat}`;
        if (used.has(key)) return { error: `「${ArtifactSlots[artifactSlot].label} · ${MainStatNames[mainStat]}」重复，每个组合只能配置一次。` };
        used.add(key);
      }
    }
    rules.push({ slot, mainStats: slot === 'flowerFeather' ? [] : mainStats.slice(), weights: weights.slice() });
  }
  return { rules: rules as [PresetRule, ...PresetRule[]] };
}

export function matchingPresetRule({ rules }: CharacterPreset, slot?: ArtifactSlot, mainStat?: MainStatKey) {
  if (rules[0].slot === 'general') return rules[0];
  if (!slot || !mainStat) return undefined;
  return rules.find(rule => rule.slot === 'flowerFeather'
    ? (slot === 'flower' || slot === 'feather') && ArtifactSlots[slot].mainStats[0] === mainStat
    : rule.slot === slot && rule.mainStats.includes(mainStat));
}
