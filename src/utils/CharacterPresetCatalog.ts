import { standardPresetRules, type CharacterPreset } from './CharacterPresets';

export const CharacterPresetCatalog: readonly CharacterPreset[] = [
  {
    id: 'model:attack', name: '攻击力模型', setName: null,
    rules: [{ slot: 'general', mainStats: [], weights: [0, 100, 0, 0, 0, 0, 100, 100, 0, 0] }],
  },
  {
    id: 'model:crit', name: '双爆模型', setName: null,
    rules: [{ slot: 'general', mainStats: [], weights: [0, 0, 0, 0, 0, 0, 100, 100, 0, 0] }],
  },
  {
    id: 'keqing:thundering-fury', name: '刻晴', setName: '如雷的盛怒',
    rules: standardPresetRules([0, 75, 0, 0, 0, 0, 100, 100, 75, 0], 'atkPercent', 'electroDamage'),
  },
  {
    id: 'neuvillette:marechaussee', name: '那维莱特', setName: '逐影猎人',
    rules: standardPresetRules([0, 0, 0, 100, 0, 0, 100, 100, 0, 15], 'hpPercent', 'hydroDamage'),
  },
];
