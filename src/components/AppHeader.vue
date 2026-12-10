<script setup lang="ts">
import { computed } from 'vue';
import { useColorMode } from '#imports';
import AppLogo from './AppLogo.vue';

const props = defineProps<{ showPresets: boolean }>();
const emit = defineEmits<{ navigate: [to: string] }>();

const colorMode = useColorMode();
const isDark = computed(() => colorMode.value === 'dark');
const items = computed(() => [
  { label: '截图分析', to: '#analysis', active: !props.showPresets },
  { label: '角色预设', to: '#presets', active: props.showPresets },
]);

function toggleTheme() {
  colorMode.preference = isDark.value ? 'light' : 'dark';
}

function navigate(event: MouseEvent, to: string) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  emit('navigate', to);
}
</script>

<template>
  <header class="sticky top-0 z-40 border-b border-default bg-default/80 backdrop-blur-md">
    <div class="mx-auto flex h-14 max-w-7xl items-center gap-6 px-6 lg:px-8">
      <a href="#analysis" class="flex items-center gap-2.5" @click="navigate($event, '#analysis')">
        <AppLogo class="size-7" />
        <span class="text-[15px] font-semibold tracking-tight text-highlighted">圣遗物分析仪</span>
      </a>

      <nav aria-label="主导航" class="flex h-full items-center gap-6">
        <a v-for="item in items" :key="item.to" :href="item.to" :aria-current="item.active ? 'page' : undefined"
          @click="navigate($event, item.to)"
          class="relative flex h-full items-center text-sm transition-colors"
          :class="item.active
            ? 'font-medium text-highlighted after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-primary'
            : 'text-muted hover:text-highlighted'">
          {{ item.label }}
        </a>
      </nav>

      <div class="ms-auto flex items-center gap-1">
        <UButton :icon="isDark ? 'i-lucide-sun' : 'i-lucide-moon'" color="neutral" variant="ghost"
          :aria-label="isDark ? '切换到浅色模式' : '切换到深色模式'" @click="toggleTheme" />
        <UButton icon="i-lucide-github" color="neutral" variant="ghost"
          to="https://github.com/rogeryoungh/gi-artifact-analysis" target="_blank" aria-label="GitHub" />
      </div>
    </div>
  </header>
</template>
