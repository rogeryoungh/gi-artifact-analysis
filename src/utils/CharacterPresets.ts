import { ArtifactSlots, MainStatNames, type ArtifactSlot, type MainStatKey } from './ArtifactFields';
import type { ArtifactSetName } from './ArtifactSets';

export interface PresetRule {
  readonly slot: Exclude<ArtifactSlot, 'flower' | 'feather'> | 'general' | 'flowerFeather';
  readonly mainStats: readonly MainStatKey[];
  readonly weights: readonly number[];
}
export interface PresetConfig {
  readonly name: string;
  readonly setName: ArtifactSetName | null;
  readonly rules: readonly [PresetRule, ...PresetRule[]];
}
export interface CharacterPreset extends PresetConfig { readonly id: string }

// Missing entries use the catalog, null hides a catalog entry, and a config overrides it or adds a user preset.
export type PresetOverrides = Readonly<Record<string, PresetConfig | null>>;
type DraftRule = Omit<PresetRule, 'slot'> & { readonly slot?: PresetRule['slot'] };
type DraftConfig = Omit<PresetConfig, 'rules'> & { readonly rules: readonly DraftRule[] };

function sameItems<T>(a: readonly T[], b: readonly T[]) {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

export function samePresetConfig(a: DraftConfig, b: PresetConfig) {
  return a.name.trim() === b.name && a.setName === b.setName && a.rules.length === b.rules.length &&
    a.rules.every((rule, i) => {
      const other = b.rules[i];
      return rule.slot === other.slot && sameItems(rule.mainStats, other.mainStats) && sameItems(rule.weights, other.weights);
    });
}

export function validatePreset({ name, setName, rules: draft }: DraftConfig): PresetConfig | string {
  name = name.trim();
  if (!name) return '请输入预设名称';
  const used = new Set<string>();
  let rules: [PresetRule, ...PresetRule[]] | undefined;
  for (const { slot, mainStats, weights } of draft) {
    const group = `权重组 ${(rules?.length ?? 0) + 1}`;
    if (!slot) return `${group}：请选择部位。`;
    const filtered = slot !== 'general' && slot !== 'flowerFeather';
    if (slot === 'general' && draft.length > 1) return `${group}：通用权重不能与指定部位的权重组同时使用。`;
    if (slot !== 'general') {
      // 花羽 is indivisible; its first overlapping combination is always the flower.
      const { label, mainStats: allowed }: { label: string; mainStats: readonly MainStatKey[] } =
        ArtifactSlots[slot === 'flowerFeather' ? 'flower' : slot];
      const stats = filtered ? mainStats : allowed;
      if (!stats.length) return `${group}：请选择至少一个主词条。`;
      for (const stat of stats) {
        if (!allowed.includes(stat)) return `${group}：主词条不适用于所选部位。`;
        const key = `${slot}:${stat}`;
        if (used.has(key)) return `「${label} · ${MainStatNames[stat]}」重复，每个组合只能配置一次。`;
        used.add(key);
      }
    }
    const rule = { slot, mainStats: filtered ? mainStats : [], weights };
    if (rules) rules.push(rule);
    else rules = [rule];
  }
  return rules ? { name, setName, rules } : '至少需要一个权重组';
}

export function matchingPresetRule({ rules }: CharacterPreset, slot?: ArtifactSlot, mainStat?: MainStatKey) {
  if (rules[0].slot === 'general') return rules[0];
  if (!slot || !mainStat) return undefined;
  return rules.find(rule => rule.slot === 'flowerFeather'
    ? (slot === 'flower' || slot === 'feather') && ArtifactSlots[slot].mainStats[0] === mainStat
    : rule.slot === slot && rule.mainStats.includes(mainStat));
}
