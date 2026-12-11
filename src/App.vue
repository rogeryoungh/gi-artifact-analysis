<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue';
import { useColorMode } from '#imports';
import CharacterPresetsPage from './components/CharacterPresetsPage.vue';
import MainPage from './components/MainPage.vue';
import { loadPresetOverrides, resolveCharacterPresets } from './utils/CharacterPresetStorage';

const presetOverrides = shallowRef(loadPresetOverrides());
const presets = computed(() => resolveCharacterPresets(presetOverrides.value));

const showPresets = ref(location.hash === '#presets');
const presetPage = useTemplateRef('presetPage');

const colorMode = useColorMode();
const dark = computed(() => colorMode.value === 'dark');
const links = computed(() => [
  { to: '#analysis', label: '截图分析', active: !showPresets.value },
  { to: '#presets', label: '角色预设', active: showPresets.value },
]);

function navigate(event: MouseEvent, to: string) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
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
      <header class="sticky top-0 z-40 border-b border-default bg-default/80 backdrop-blur-md">
        <div class="mx-auto flex h-14 max-w-7xl items-center gap-6 px-6 lg:px-8">
          <a href="#analysis" class="flex items-center gap-2.5" @click="navigate($event, '#analysis')">
            <svg class="size-7" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <rect width="32" height="32" rx="8" class="text-primary" fill="currentColor" />
              <path d="M16 5.5c.5 4.6 1.9 6 6.5 6.5-4.6.5-6 1.9-6.5 6.5-.5-4.6-1.9-6-6.5-6.5 4.6-.5 6-1.9 6.5-6.5Z" fill="var(--ui-bg)" />
            </svg>
            <span class="text-[15px] font-semibold tracking-tight text-highlighted">圣遗物分析仪</span>
          </a>
          <nav aria-label="主导航" class="flex h-full items-center gap-6">
            <a v-for="link in links" :key="link.to" :href="link.to" :aria-current="link.active ? 'page' : undefined"
              class="relative flex h-full items-center text-sm transition-colors"
              :class="link.active ? 'font-medium text-highlighted after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-primary' : 'text-muted hover:text-highlighted'"
              @click="navigate($event, link.to)">{{ link.label }}</a>
          </nav>
          <div class="ms-auto flex items-center gap-1">
            <UButton :icon="dark ? 'i-lucide-sun' : 'i-lucide-moon'" color="neutral" variant="ghost"
              :aria-label="dark ? '切换到浅色模式' : '切换到深色模式'" @click="colorMode.preference = dark ? 'light' : 'dark'" />
            <UButton icon="i-lucide-github" color="neutral" variant="ghost"
              to="https://github.com/rogeryoungh/gi-artifact-analysis" target="_blank" aria-label="GitHub" />
          </div>
        </div>
      </header>
      <CharacterPresetsPage v-if="showPresets" ref="presetPage" v-model="presetOverrides" :presets="presets" />
      <MainPage v-show="!showPresets" :presets="presets" />
      <footer class="mt-auto border-t border-default py-5 text-center text-xs text-dimmed">
        © 2026 rogeryoungh
      </footer>
    </div>
  </UApp>
</template>
