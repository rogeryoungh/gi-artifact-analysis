<template>
  <div>
    <input ref="fileInput" type="file" accept="image/*" class="hidden" @change="onFileChange" />

    <UButton color="neutral" variant="soft" class="h-full w-full justify-center overflow-hidden"
      :aria-label="imageUrl ? '更换截图' : undefined" @click="triggerUpload">
      <img v-if="imageUrl" :src="imageUrl" alt="待分析的圣遗物截图" class="max-h-full max-w-full object-contain">
      <template v-else>粘贴或点击上传</template>
    </UButton>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'

const props = defineProps<{ active: boolean }>()

const emit = defineEmits<{
  (e: 'update', file: File): void
}>()

const fileInput = ref<HTMLInputElement | null>(null)
const imageUrl = ref<string | null>(null)

// Trigger file picker
function triggerUpload() {
  fileInput.value?.click()
}

// On file input change
function onFileChange(e: Event) {
  const target = e.target as HTMLInputElement
  if (target.files && target.files[0]) {
    setImage(target.files[0])
    target.value = ""
  }
}

// Set image and notify parent
function setImage(selected: File) {
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value)
  imageUrl.value = URL.createObjectURL(selected)
  emit('update', selected)
}

// Paste handler: look for image in clipboard
function onPaste(event: ClipboardEvent) {
  if (!props.active) return
  const items = event.clipboardData?.items
  if (!items) return
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (item.type.startsWith('image/')) {
      const blob = item.getAsFile()
      if (blob) setImage(blob)
      break
    }
  }
}

// Attach global paste listener to window
onMounted(() => {
  window.addEventListener('paste', onPaste)
})

// Cleanup listeners and object URL
onUnmounted(() => {
  window.removeEventListener('paste', onPaste)
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value)
})
</script>
