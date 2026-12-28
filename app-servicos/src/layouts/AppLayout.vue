<template>
  <q-layout view="hHh lpR fFf">
    <q-header
      v-if="sessao.podeAlternar && !$route.meta.semAbas"
      class="bg-primary text-white"
    >
      <div class="row justify-center q-pa-xs">
        <q-btn-toggle
          class="modo"
          :model-value="sessao.modo"
          no-caps
          unelevated
          toggle-color="secondary"
          toggle-text-color="primary"
          color="primary"
          text-color="white"
          :options="[
            { label: 'Sou cliente', value: 'cliente' },
            { label: 'Sou prestador', value: 'prestador' },
          ]"
          @update:model-value="trocarModo"
        />
      </div>
    </q-header>

    <q-page-container>
      <router-view />
    </q-page-container>

    <q-footer v-if="!$route.meta.semAbas" class="rodape bg-white">
      <q-tabs
        no-caps
        dense
        align="justify"
        active-color="primary"
        active-bg-color="secondary"
        indicator-color="transparent"
        class="abas"
      >
        <q-route-tab
          v-for="aba in abas"
          :key="aba.nome"
          :to="{ name: aba.nome }"
          :icon="aba.icone"
          :label="aba.rotulo"
          :exact="aba.nome === 'inicio'"
        />
      </q-tabs>
    </q-footer>
  </q-layout>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { useSessaoStore } from "src/stores/sessao";
import type { Modo } from "src/stores/sessao";

const sessao = useSessaoStore();
const router = useRouter();

const ABAS_CLIENTE = [
  { nome: "inicio", rotulo: "Início", icone: "home" },
  { nome: "pedidos", rotulo: "Pedidos", icone: "assignment" },
  { nome: "conversas", rotulo: "Conversas", icone: "chat" },
  { nome: "perfil", rotulo: "Perfil", icone: "person" },
];

const ABAS_PRESTADOR = [
  { nome: "inicio", rotulo: "Início", icone: "home" },
  { nome: "trabalhos", rotulo: "Trabalhos", icone: "handyman" },
  { nome: "conversas", rotulo: "Conversas", icone: "chat" },
  { nome: "perfil", rotulo: "Perfil", icone: "person" },
];

const abas = computed(() =>
  sessao.modo === "prestador" ? ABAS_PRESTADOR : ABAS_CLIENTE,
);

function trocarModo(modo: Modo) {
  sessao.definirModo(modo);
  // As telas de um modo não servem ao outro: volta para o início do modo escolhido.
  void router.push({ name: "inicio" });
}
</script>

<style scoped>
.modo {
  border: 1px solid var(--suave);
  overflow: hidden;
}
.rodape {
  border-top: 1px solid var(--borda);
}
.abas {
  max-width: 560px;
  margin: 0 auto;
  padding: 6px 8px;
  color: var(--suave);
}
.abas :deep(.q-tab) {
  min-height: 52px;
  border-radius: 12px;
}
.abas :deep(.q-tab__label) {
  font-weight: 600;
}
</style>
