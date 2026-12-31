<!-- "Salvar este local": some quando o local já está na lista de salvos. -->
<template>
  <q-btn
    v-if="ponto && !store.jaSalvo({ ponto, endereco })"
    flat
    dense
    no-caps
    color="primary"
    icon="star_border"
    label="Salvar este local"
    @click="dialogo?.salvar({ ponto, endereco })"
  />
</template>

<script setup lang="ts">
import type LocaisSalvos from "components/LocaisSalvos.vue";
import type { EnderecoDigitado } from "src/@modules/servicos/geocodificar";
import type { Coordenadas } from "src/@modules/servicos/localizacao";
import { useLocaisSalvosStore } from "src/stores/locaisSalvos";

defineProps<{
  ponto: Coordenadas | null;
  endereco: EnderecoDigitado | null;
  dialogo: InstanceType<typeof LocaisSalvos> | null;
}>();

const store = useLocaisSalvosStore();
</script>
