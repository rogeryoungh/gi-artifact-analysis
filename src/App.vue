<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue';
import AppHeader from './components/AppHeader.vue';
import CharacterPresetsPage from './components/CharacterPresetsPage.vue';
import MainPage from './components/MainPage.vue';
import { loadPresetOverrides, resolveCharacterPresets } from './utils/CharacterPresetStorage';

const presetOverrides = shallowRef(loadPresetOverrides());
const presets = computed(() => resolveCharacterPresets(presetOverrides.value));

const showPresets = ref(location.hash === '#presets');
const presetPage = useTemplateRef('presetPage');

function navigate(to: string) {
  const go = () => { location.hash = to; };
  if (to === '#analysis' && presetPage.value) presetPage.value.guard(go);
  else go();
}

const updatePage = () => {
  showPresets.value = location.hash === '#presets';
  window.scrollTo(0, 0);
};
onMounted(() => window.addEventListener('hashchange', updatePage));
onUnmounted(() => window.removeEventListener('hashchange', updatePage));
</script>

<template>
  <UApp>
    <div class="flex min-h-screen flex-col">
      <AppHeader :show-presets="showPresets" @navigate="navigate" />
      <CharacterPresetsPage v-if="showPresets" ref="presetPage" v-model="presetOverrides" :presets="presets" />
      <MainPage v-show="!showPresets" :presets="presets" />
      <footer class="mt-auto border-t border-default py-5 text-center text-xs text-dimmed">
        © 2026 rogeryoungh
      </footer>
    </div>
  </UApp>
</template>
