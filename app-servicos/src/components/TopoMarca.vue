<template>
  <section class="topo-marca bg-primary text-white">
    <div class="conteudo">
      <img
        v-if="logo"
        :src="LOGO_HORIZONTAL_CLARA"
        :alt="NOME_APP"
        class="logo"
      />
      <div v-if="saudacao" class="text-body1">{{ saudacao }}</div>
      <h1 class="titulo">{{ titulo }}</h1>
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
import { LOGO_HORIZONTAL_CLARA, NOME_APP } from "src/@modules/servicos/marca";

withDefaults(
  defineProps<{
    titulo: string;
    saudacao?: string;
    /** Desligue quando o cabeçalho do layout já mostra a logo. */
    logo?: boolean;
    /** Largura do conteúdo; acompanha a da página logo abaixo. */
    largura?: string;
  }>(),
  { saudacao: "", logo: true, largura: "560px" },
);
</script>

<style scoped>
.topo-marca {
  border-radius: 0 0 24px 24px;
}
.conteudo {
  max-width: v-bind(largura);
  margin: 0 auto;
  padding: 16px 16px 24px;
}
.logo {
  display: block;
  height: 56px;
  margin-bottom: 12px;
}
.titulo {
  margin: 0;
  font-size: 28px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: normal;
}
</style>
