<template>
  <q-layout view="hHh lpR fFf">
    <q-header class="bg-white text-grey-9" bordered>
      <q-toolbar class="barra">
        <q-avatar size="32px" rounded>
          <img :src="marca.icone" alt="" />
        </q-avatar>
        <q-toolbar-title class="text-weight-bold text-primary">{{
          marca.nomeApp
        }}</q-toolbar-title>
        <q-btn
          flat
          no-caps
          color="primary"
          label="Entrar"
          :to="{ name: 'entrar' }"
          @click="destino.limpar()"
        />
      </q-toolbar>
    </q-header>

    <q-page-container>
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { useMarcaStore } from "src/stores/marca";
import { destino } from "src/@modules/sessao/destino";

const marca = useMarcaStore();
</script>

<style scoped>
.barra {
  max-width: 900px;
  margin: 0 auto;
}
</style>
