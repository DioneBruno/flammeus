<template>
  <q-layout view="hHh lpR fFf">
    <q-header class="bg-primary text-white">
      <q-toolbar class="barra">
        <router-link :to="{ name: 'vitrine' }" class="logo">
          <img :src="LOGO_HORIZONTAL_CLARA" :alt="NOME_APP" />
        </router-link>
        <q-space />
        <q-btn
          flat
          no-caps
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
import { LOGO_HORIZONTAL_CLARA, NOME_APP } from "src/@modules/servicos/marca";
import { destino } from "src/@modules/sessao/destino";
</script>

<style scoped>
.barra {
  max-width: 900px;
  margin: 0 auto;
  min-height: 64px;
}
.logo img {
  display: block;
  height: 48px;
}
</style>
