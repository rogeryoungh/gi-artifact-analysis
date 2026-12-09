export interface CharacterPreset {
  id: number;
  name: string;
  weights: number[];
}

const STORAGE_KEY = 'artifact-analysis.character-presets.v1';

export function loadCharacterPresets(): CharacterPreset[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) {
      const presets: unknown = JSON.parse(saved);
      if (Array.isArray(presets)) return presets;
    }
  } catch (error) {
    console.warn('无法读取已保存的角色预设', error);
  }

  return [
    { id: 1, name: '攻击力模型', weights: [0, 100, 0, 0, 0, 0, 100, 100, 0, 0] },
    { id: 2, name: '刻晴', weights: [0, 75, 0, 0, 0, 0, 100, 100, 75, 0] },
    { id: 3, name: '那维莱特', weights: [0, 0, 0, 100, 0, 0, 100, 100, 0, 15] },
  ];
}

export function storeCharacterPresets(presets: CharacterPreset[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
}
