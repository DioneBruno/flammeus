<template>
  <q-layout view="hHh lpR fFf">
    <q-page-container>
      <q-page class="pagina column justify-center">
        <img
          :src="LOGO_SIMBOLO_CLARA"
          :alt="NOME_APP"
          class="logo self-center"
        />
        <div
          class="text-subtitle1 text-weight-bold text-center q-mt-sm q-mb-lg"
        >
          {{ SLOGAN }}
        </div>
        <router-view />
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import {
  LOGO_SIMBOLO_CLARA,
  NOME_APP,
  SLOGAN,
} from "src/@modules/servicos/marca";
</script>

<style scoped>
.logo {
  height: 150px;
}
</style>
