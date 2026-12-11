<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';

defineProps<{ imageUrl: string | null }>();
const emit = defineEmits<{ update: [file: File] }>();
function paste({ clipboardData }: ClipboardEvent) {
  for (const item of clipboardData?.items ?? []) {
    if (!item.type.startsWith('image/')) continue;
    const file = item.getAsFile();
    if (file) emit('update', file);
    return;
  }
}
onMounted(() => window.addEventListener('paste', paste));
onUnmounted(() => window.removeEventListener('paste', paste));
</script>

<template>
  <!-- @vue-generic {false, File} -->
  <UFileUpload variant="area" accept="image/*" reset :preview="false" :model-value="null"
    @update:model-value="file => file && emit('update', file)"
    :ui="{ base: `group relative flex-none cursor-pointer overflow-hidden bg-transparent p-0 data-[dragging=true]:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${imageUrl
      ? 'h-72 border-0' : 'h-64 border-accented hover:border-primary hover:bg-primary/5'}`, wrapper: 'size-full p-0' }">
    <template #leading>
      <span class="sr-only">{{ imageUrl ? '更换截图' : '上传圣遗物截图' }}</span>
      <template v-if="imageUrl">
        <img :src="imageUrl" alt="待分析的圣遗物截图" aria-hidden="true" class="max-h-full max-w-full rounded-md object-contain">
        <span aria-hidden="true" class="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-linear-to-t from-black/60 to-transparent pt-8 pb-3 text-xs font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <UIcon name="i-lucide-image-up" class="size-3.5" /> 更换截图
        </span>
      </template>
      <span v-else aria-hidden="true" class="flex flex-col items-center gap-2 px-6 text-center">
        <span class="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"><UIcon name="i-lucide-image-plus" class="size-6" /></span>
        <span class="mt-1 text-base font-medium text-highlighted">粘贴截图，或点击选择图片</span>
        <span class="flex items-center gap-1 text-sm text-muted"><UKbd value="Ctrl" /><UKbd value="V" />，或直接拖入</span>
      </span>
      <span aria-hidden="true"
        class="pointer-events-none absolute inset-0 hidden items-center justify-center gap-2 rounded-lg border-2 border-primary bg-primary/10 text-sm font-medium text-primary backdrop-blur-xs group-data-[dragging=true]:flex">
        <UIcon name="i-lucide-download" class="size-4" /> 松开鼠标导入截图
      </span>
    </template>
  </UFileUpload>
</template>
