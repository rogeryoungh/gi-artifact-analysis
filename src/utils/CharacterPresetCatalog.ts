import { SubstatKey, Substats } from './Artifact';
import { standardPresetRules, type CharacterPreset } from './CharacterPresets';

const doubleCrit = { CRIT_RATE: 100, CRIT_DMG: 100 };

// Guides inform set and stat choices. These per-roll weights are editable defaults, not stat caps or a damage formula.
function weights(values: Partial<Record<keyof typeof SubstatKey, number>>) {
  return Substats.map((_, index) => values[SubstatKey[index] as keyof typeof SubstatKey] ?? 0);
}

export const CharacterPresetCatalog: readonly CharacterPreset[] = [
  {
    id: 'model:crit', name: '双爆模型', setName: null,
    rules: [{ slot: 'general', mainStats: [], weights: weights(doubleCrit) }],
  },
  {
    id: 'keqing:thundering-fury', name: '刻晴', setName: '如雷的盛怒',
    rules: standardPresetRules(weights({ ...doubleCrit, ATK_PERCENT: 75, ELEMENTAL_MASTERY: 75 }), {
      sands: ['atkPercent'], goblet: ['electroDamage'],
    }),
  },
  {
    id: 'neuvillette:marechaussee', name: '那维莱特', setName: '逐影猎人',
    rules: standardPresetRules(weights({ ...doubleCrit, HP_PERCENT: 100, ENERGY_RECHARGE: 15 }), {
      sands: ['hpPercent'], goblet: ['hydroDamage'],
    }),
  },
  {
    // https://keqingmains.com/q/furina-quickguide/#Artifact_Stats
    id: 'furina:golden-troupe', name: '芙宁娜', setName: '黄金剧团',
    rules: standardPresetRules(weights({ ...doubleCrit, HP_PERCENT: 75, ENERGY_RECHARGE: 100 }), {
      sands: ['hpPercent', 'energyRecharge'], goblet: ['hpPercent', 'hydroDamage'],
    }),
  },
  {
    // https://keqingmains.com/q/yelan-quickguide/#Artifact_Stats
    id: 'yelan:emblem', name: '夜兰', setName: '绝缘之旗印',
    rules: standardPresetRules(weights({ ...doubleCrit, HP_PERCENT: 75, ENERGY_RECHARGE: 100 }), {
      sands: ['hpPercent', 'energyRecharge'], goblet: ['hydroDamage', 'hpPercent'],
      circlet: ['critRate', 'critDamage', 'hpPercent'],
    }),
  },
  {
    // https://keqingmains.com/q/xingqiu-quickguide/#Artifact_Stats
    id: 'xingqiu:emblem', name: '行秋', setName: '绝缘之旗印',
    rules: standardPresetRules(weights({ ...doubleCrit, ATK_PERCENT: 75, ENERGY_RECHARGE: 100 }), {
      sands: ['energyRecharge', 'atkPercent'], goblet: ['hydroDamage'],
    }),
  },
  {
    // https://keqingmains.com/q/xiangling-quickguide/#Artifact_Stats
    id: 'xiangling:emblem-vape', name: '香菱', setName: '绝缘之旗印',
    rules: standardPresetRules(weights({ ...doubleCrit, ATK_PERCENT: 75, ELEMENTAL_MASTERY: 75, ENERGY_RECHARGE: 100 }), {
      sands: ['energyRecharge', 'elementalMastery', 'atkPercent'], goblet: ['pyroDamage'],
    }),
  },
  {
    // https://keqingmains.com/q/raiden-quickguide/#On-Field_DPS
    id: 'raiden:emblem', name: '雷电将军', setName: '绝缘之旗印',
    rules: standardPresetRules(weights({ ...doubleCrit, ATK_PERCENT: 75, ENERGY_RECHARGE: 100 }), {
      sands: ['atkPercent', 'energyRecharge'], goblet: ['electroDamage', 'atkPercent'],
    }),
  },
  {
    // https://keqingmains.com/q/nahida-quickguide/#Artifact_Stats
    id: 'nahida:deepwood', name: '纳西妲', setName: '深林的记忆',
    rules: standardPresetRules(weights({ CRIT_RATE: 75, CRIT_DMG: 75, ELEMENTAL_MASTERY: 100, ENERGY_RECHARGE: 75 }), {
      sands: ['elementalMastery'], goblet: ['elementalMastery', 'dendroDamage'],
      circlet: ['elementalMastery', 'critRate', 'critDamage'],
    }),
  },
  {
    // https://keqingmains.com/q/bennett-quickguide/#Artifact_Stats
    id: 'bennett:noblesse-healing', name: '班尼特', setName: '昔日宗室之仪',
    rules: standardPresetRules(weights({ HP: 25, HP_PERCENT: 75, ENERGY_RECHARGE: 100 }), {
      sands: ['energyRecharge', 'hpPercent'], goblet: ['hpPercent'], circlet: ['healing', 'hpPercent'],
    }),
  },
  {
    // https://keqingmains.com/q/arlecchino-quickguide/#Artifact_Stats
    id: 'arlecchino:whimsy-vape', name: '阿蕾奇诺', setName: '谐律异想断章',
    rules: standardPresetRules(weights({ ...doubleCrit, ATK_PERCENT: 75, ELEMENTAL_MASTERY: 75 }), {
      sands: ['atkPercent', 'elementalMastery'], goblet: ['pyroDamage', 'atkPercent'],
    }),
  },
  {
    // https://keqingmains.com/q/skirk-quickguide/#Artifact_Stats
    id: 'skirk:galleries', name: '丝柯克', setName: '深廊终曲',
    rules: standardPresetRules(weights({ ...doubleCrit, ATK: 25, ATK_PERCENT: 75 }), {
      sands: ['atkPercent'], goblet: ['cryoDamage', 'atkPercent'], circlet: ['critRate', 'critDamage', 'atkPercent'],
    }),
  },
  {
    // https://keqingmains.com/q/mavuika-quickguide/#Artifact_Stats
    id: 'mavuika:codex-vape-melt', name: '玛薇卡', setName: '黑曜秘典',
    rules: standardPresetRules(weights({ CRIT_RATE: 75, CRIT_DMG: 100, ELEMENTAL_MASTERY: 85, ATK_PERCENT: 65, ATK: 25 }), {
      sands: ['atkPercent', 'elementalMastery'], goblet: ['pyroDamage'],
    }),
  },
];
