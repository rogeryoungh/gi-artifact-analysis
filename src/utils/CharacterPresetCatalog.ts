import { SubstatKey, Substats } from './Artifact';
import type { ArtifactSetName } from './ArtifactSets';
import type { MainStatKey } from './ArtifactFields';
import type { CharacterPreset, PresetRule } from './CharacterPresets';

const doubleCrit = { CRIT_RATE: 100, CRIT_DMG: 100 };
type Weights = Partial<Record<keyof typeof SubstatKey, number>>;
// Guides inform set and stat choices. These per-roll weights are editable defaults, not stat caps or a damage formula.
const weights = (values: Weights) => Substats.map((_, index) => values[SubstatKey[index] as keyof typeof SubstatKey] ?? 0);

function build(id: string, name: string, setName: ArtifactSetName, values: Weights,
  sands: MainStatKey[], goblet: MainStatKey[], circlet: MainStatKey[] = ['critRate', 'critDamage']): CharacterPreset {
  const sharedWeights = weights(values);
  const rule = (slot: PresetRule['slot'], mainStats: MainStatKey[]) => ({ slot, mainStats, weights: sharedWeights });
  return { id, name, setName, rules: [rule('flowerFeather', []), rule('sands', sands), rule('goblet', goblet), rule('circlet', circlet)] };
}

export const CharacterPresetCatalog: readonly CharacterPreset[] = [
  { id: 'model:crit', name: '双爆模型', setName: null, rules: [{ slot: 'general', mainStats: [], weights: weights(doubleCrit) }] },
  build('keqing:thundering-fury', '刻晴', '如雷的盛怒', { ...doubleCrit, ATK_PERCENT: 75, ELEMENTAL_MASTERY: 75 },
    ['atkPercent'], ['electroDamage']),
  build('neuvillette:marechaussee', '那维莱特', '逐影猎人', { ...doubleCrit, HP_PERCENT: 100, ENERGY_RECHARGE: 15 },
    ['hpPercent'], ['hydroDamage']),
  // https://keqingmains.com/q/furina-quickguide/#Artifact_Stats
  build('furina:golden-troupe', '芙宁娜', '黄金剧团', { ...doubleCrit, HP_PERCENT: 75, ENERGY_RECHARGE: 100 },
    ['hpPercent', 'energyRecharge'], ['hpPercent', 'hydroDamage']),
  // https://keqingmains.com/q/yelan-quickguide/#Artifact_Stats
  build('yelan:emblem', '夜兰', '绝缘之旗印', { ...doubleCrit, HP_PERCENT: 75, ENERGY_RECHARGE: 100 },
    ['hpPercent', 'energyRecharge'], ['hydroDamage', 'hpPercent'], ['critRate', 'critDamage', 'hpPercent']),
  // https://keqingmains.com/q/xingqiu-quickguide/#Artifact_Stats
  build('xingqiu:emblem', '行秋', '绝缘之旗印', { ...doubleCrit, ATK_PERCENT: 75, ENERGY_RECHARGE: 100 },
    ['energyRecharge', 'atkPercent'], ['hydroDamage']),
  // https://keqingmains.com/q/xiangling-quickguide/#Artifact_Stats
  build('xiangling:emblem-vape', '香菱', '绝缘之旗印', { ...doubleCrit, ATK_PERCENT: 75, ELEMENTAL_MASTERY: 75, ENERGY_RECHARGE: 100 },
    ['energyRecharge', 'elementalMastery', 'atkPercent'], ['pyroDamage']),
  // https://keqingmains.com/q/raiden-quickguide/#On-Field_DPS
  build('raiden:emblem', '雷电将军', '绝缘之旗印', { ...doubleCrit, ATK_PERCENT: 75, ENERGY_RECHARGE: 100 },
    ['atkPercent', 'energyRecharge'], ['electroDamage', 'atkPercent']),
  // https://keqingmains.com/q/nahida-quickguide/#Artifact_Stats
  build('nahida:deepwood', '纳西妲', '深林的记忆', { CRIT_RATE: 75, CRIT_DMG: 75, ELEMENTAL_MASTERY: 100, ENERGY_RECHARGE: 75 },
    ['elementalMastery'], ['elementalMastery', 'dendroDamage'], ['elementalMastery', 'critRate', 'critDamage']),
  // https://keqingmains.com/q/bennett-quickguide/#Artifact_Stats
  build('bennett:noblesse-healing', '班尼特', '昔日宗室之仪', { HP: 25, HP_PERCENT: 75, ENERGY_RECHARGE: 100 },
    ['energyRecharge', 'hpPercent'], ['hpPercent'], ['healing', 'hpPercent']),
  // https://keqingmains.com/q/arlecchino-quickguide/#Artifact_Stats
  build('arlecchino:whimsy-vape', '阿蕾奇诺', '谐律异想断章', { ...doubleCrit, ATK_PERCENT: 75, ELEMENTAL_MASTERY: 75 },
    ['atkPercent', 'elementalMastery'], ['pyroDamage', 'atkPercent']),
  // https://keqingmains.com/q/skirk-quickguide/#Artifact_Stats
  build('skirk:galleries', '丝柯克', '深廊终曲', { ...doubleCrit, ATK: 25, ATK_PERCENT: 75 },
    ['atkPercent'], ['cryoDamage', 'atkPercent'], ['critRate', 'critDamage', 'atkPercent']),
  // https://keqingmains.com/q/mavuika-quickguide/#Artifact_Stats
  build('mavuika:codex-vape-melt', '玛薇卡', '黑曜秘典', { CRIT_RATE: 75, CRIT_DMG: 100, ELEMENTAL_MASTERY: 85, ATK_PERCENT: 65, ATK: 25 },
    ['atkPercent', 'elementalMastery'], ['pyroDamage']),
];
