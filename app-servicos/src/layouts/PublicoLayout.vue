<template>
  <q-layout view="hHh lpR fFf">
    <q-page-container>
      <q-page class="pagina column justify-center">
        <q-avatar size="72px" rounded class="self-center q-mb-sm">
          <img :src="marca.icone" alt="" />
        </q-avatar>
        <div class="text-h5 text-weight-bold text-primary q-mb-lg text-center">{{ marca.nomeApp }}</div>
        <router-view />
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import { useMarcaStore } from "src/stores/marca";

const marca = useMarcaStore();
</script>
