<template>
  <div v-if="lado === 'centro'" class="text-center text-caption text-grey-7 q-px-md q-my-sm">{{ texto }}</div>
  <div v-else class="row q-mb-sm" :class="lado === 'direita' ? 'justify-end' : 'justify-start'">
    <div class="balao q-pa-sm rounded-borders" :class="lado === 'direita' ? 'bg-blue-1' : 'bg-grey-2'">
      <div class="text-caption text-weight-medium text-grey-8">{{ autor }}</div>
      <slot />
      <div v-if="texto" class="balao__texto">{{ texto }}</div>
      <div class="text-caption text-grey-7 text-right">{{ quando }}</div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";

export default defineComponent({
  name: "BalaoMensagem",
  props: {
    lado: { type: String as PropType<"esquerda" | "direita" | "centro">, required: true },
    autor: { type: String, default: "" },
    texto: { type: String as PropType<string | null>, default: null },
    quando: { type: String, required: true },
  },
});
</script>

<style scoped>
.balao {
  max-width: 82%;
  color: #1d1d1d;
}
.balao__texto {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
