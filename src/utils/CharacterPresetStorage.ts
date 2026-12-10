import { CharacterPresetCatalog } from './CharacterPresetCatalog';
import { samePresetConfig, type CharacterPreset, type PresetConfig, type PresetOverrides } from './CharacterPresets';

const STORAGE_KEY = 'artifact-analysis.character-preset-overrides.v1';
const catalogById = new Map(CharacterPresetCatalog.map(preset => [preset.id, preset]));

export function resolveCharacterPresets(overrides: PresetOverrides): CharacterPreset[] {
  const presets: CharacterPreset[] = [];
  for (const preset of CharacterPresetCatalog) {
    const override = overrides[preset.id];
    if (override !== null) presets.push(override ? { id: preset.id, ...override } : preset);
  }
  for (const [id, config] of Object.entries(overrides)) {
    if (config && !catalogById.has(id)) presets.push({ id, ...config });
  }
  return presets;
}

export function loadPresetOverrides(): PresetOverrides {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === null ? {} : JSON.parse(saved);
  } catch (error) {
    console.warn('无法读取已保存的角色预设', error);
  }
  return {};
}

export function storePresetChange(overrides: PresetOverrides, id: string, config: PresetConfig | null): PresetOverrides {
  const next = { ...overrides };
  const builtin = catalogById.get(id);
  if (config === null ? id.startsWith('user:') : builtin && samePresetConfig(config, builtin)) delete next[id];
  else next[id] = config;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}
