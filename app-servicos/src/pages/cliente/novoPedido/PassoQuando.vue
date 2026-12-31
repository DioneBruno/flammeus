<template>
  <q-form class="column q-gutter-y-md" @submit.prevent="enviar">
    <div>
      <div class="text-subtitle2 q-mb-xs">Quando você precisa?</div>
      <div class="row q-gutter-xs q-mb-sm">
        <q-chip
          v-for="opcao in OPCOES_QUANDO"
          :key="opcao"
          clickable
          :outline="quando !== opcao"
          color="primary"
          :text-color="quando === opcao ? 'white' : 'primary'"
          :label="opcao"
          @click="quando = opcao"
        />
      </div>
      <q-input
        v-model="quando"
        outlined
        label="Ou escreva (ex.: sexta de manhã)"
        maxlength="60"
      />
    </div>

    <q-btn
      type="submit"
      color="secondary"
      text-color="primary"
      unelevated
      no-caps
      label="Enviar pedido"
      class="botao-grande"
      :loading="enviando"
    />
    <q-btn
      flat
      no-caps
      color="primary"
      label="Voltar"
      :disable="enviando"
      @click="passo = 3"
    />
  </q-form>
</template>

<script setup lang="ts">
import { useNovoPedido } from "./useNovoPedido";

const OPCOES_QUANDO = ["Agora", "Hoje", "Esta semana", "Sem pressa"];

const { passo, quando, enviando, enviar } = useNovoPedido();
</script>
