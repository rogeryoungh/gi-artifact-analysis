import { ArtifactSlots, MainStatNames, type ArtifactSlot, type MainStatKey } from './ArtifactFields';
import type { ArtifactSetName } from './ArtifactSets';

export interface PresetRule {
  readonly slot: ArtifactSlot | 'general' | 'flowerFeather';
  readonly mainStats: readonly MainStatKey[];
  readonly weights: readonly number[];
}

type PresetRules = readonly [PresetRule, ...PresetRule[]];

export interface PresetConfig {
  readonly name: string;
  readonly setName: ArtifactSetName | null;
  readonly rules: PresetRules;
}

export interface CharacterPreset extends PresetConfig {
  readonly id: string;
}

// Missing entries use the catalog, null hides a catalog entry, and a config overrides it or adds a user preset.
export type PresetOverrides = Readonly<Record<string, PresetConfig | null>>;

export function standardPresetRules(
  weights: readonly number[],
  { sands, goblet, circlet = ['critRate', 'critDamage'] }: {
    sands: readonly MainStatKey[];
    goblet: readonly MainStatKey[];
    circlet?: readonly MainStatKey[];
  },
): PresetRules {
  return [
    { slot: 'flowerFeather', mainStats: [], weights },
    { slot: 'sands', mainStats: sands, weights },
    { slot: 'goblet', mainStats: goblet, weights },
    { slot: 'circlet', mainStats: circlet, weights },
  ];
}

export function samePresetConfig(a: PresetConfig, b: PresetConfig) {
  return a.name === b.name && a.setName === b.setName && a.rules.length === b.rules.length &&
    a.rules.every((rule, i) => {
      const other = b.rules[i];
      return rule.slot === other.slot &&
        rule.mainStats.length === other.mainStats.length &&
        rule.mainStats.every((stat, index) => stat === other.mainStats[index]) &&
        rule.weights.length === other.weights.length &&
        rule.weights.every((weight, index) => weight === other.weights[index]);
    });
}

const flowerFeatherSlots = ['flower', 'feather'] as const;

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
