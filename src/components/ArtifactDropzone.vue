<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';

const props = defineProps<{ active: boolean; imageUrl: string | null }>();
const emit = defineEmits<{ update: [file: File] }>();

const fileInput = ref<HTMLInputElement | null>(null);
const dragging = ref(false);

function triggerUpload() {
  fileInput.value?.click();
}

function setImage(selected: File) {
  emit('update', selected);
}

function onFileChange(event: Event) {
  const target = event.target as HTMLInputElement;
  const selected = target.files?.[0];
  target.value = '';
  if (selected) setImage(selected);
}

function onPaste(event: ClipboardEvent) {
  if (!props.active) return;
  const items = event.clipboardData?.items;
  if (!items) return;
  for (const item of items) {
    if (!item.type.startsWith('image/')) continue;
    const blob = item.getAsFile();
    if (blob) setImage(blob);
    return;
  }
}

function onDragOver(event: DragEvent) {
  event.preventDefault();
  dragging.value = true;
}

function onDrop(event: DragEvent) {
  event.preventDefault();
  dragging.value = false;
  const selected = event.dataTransfer?.files[0];
  if (selected?.type.startsWith('image/')) setImage(selected);
}

onMounted(() => window.addEventListener('paste', onPaste));
onUnmounted(() => window.removeEventListener('paste', onPaste));
</script>

<template>
  <div class="relative" @dragover="onDragOver" @dragleave="dragging = false" @drop="onDrop">
    <input ref="fileInput" type="file" accept="image/*" class="hidden" aria-hidden="true" tabindex="-1"
      @change="onFileChange" />

    <button type="button"
      class="group relative flex w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      :class="imageUrl ? 'h-72' : 'h-64 border border-dashed border-accented hover:border-primary hover:bg-primary/5'"
      :aria-label="imageUrl ? '更换截图' : '上传圣遗物截图'" @click="triggerUpload">
      <img v-if="imageUrl" :src="imageUrl" alt="待分析的圣遗物截图" class="max-h-full max-w-full rounded-md object-contain">
      <slot v-else />
      <span v-if="imageUrl"
        class="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-linear-to-t from-black/60 to-transparent pt-8 pb-3 text-xs font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        <UIcon name="i-lucide-image-up" class="size-3.5" />
        更换截图
      </span>
    </button>

    <div v-if="dragging"
      class="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 rounded-lg border-2 border-primary bg-primary/10 text-sm font-medium text-primary backdrop-blur-xs">
      <UIcon name="i-lucide-download" class="size-4" />
      松开鼠标导入截图
    </div>
  </div>
</template>
