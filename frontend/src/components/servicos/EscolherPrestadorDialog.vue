<template>
  <q-dialog :model-value="modelValue" @update:model-value="(v: boolean) => $emit('update:modelValue', v)" @show="buscar">
    <q-card style="width: 520px; max-width: 95vw">
      <q-card-section class="q-pb-none">
        <div class="text-h6">{{ titulo }}</div>
        <div class="text-caption text-grey-7">Prestadores aprovados que atendem o serviço e a cidade deste pedido</div>
        <q-input v-model="busca" dense outlined clearable debounce="300" label="Buscar por nome" class="q-mt-md" @update:model-value="buscar">
          <template v-slot:prepend><q-icon name="search" /></template>
        </q-input>
      </q-card-section>
      <q-card-section style="max-height: 50vh" class="scroll">
        <div v-if="carregando" class="text-center q-pa-md"><q-spinner color="primary" size="28px" /></div>
        <div v-else-if="!lista.length" class="text-grey-7 text-center q-pa-md">
          {{ busca ? "Nenhum prestador com esse nome" : "Nenhum prestador aprovado atende este serviço nesta cidade" }}
        </div>
        <q-list v-else separator>
          <q-item v-for="p in lista" :key="p.uuid" class="q-px-none">
            <q-item-section>
              <q-item-label>{{ p.nome }}</q-item-label>
              <q-item-label caption>
                {{ formatarTelefone(p.telefone) }}<template v-if="p.notaMedia !== null"> · nota {{ p.notaMedia.toLocaleString("pt-BR") }}</template>
              </q-item-label>
            </q-item-section>
            <q-item-section side>
              <q-btn outline no-caps color="primary" :label="rotuloAcao" :aria-label="`${rotuloAcao} ${p.nome}`" @click="$emit('escolher', p)" />
            </q-item-section>
          </q-item>
        </q-list>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn v-close-popup flat no-caps label="Fechar" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script lang="ts">
import { defineComponent, ref } from "vue";
import type { PrestadorDisponivel } from "src/@modules/servicos/pedido.http";
import { ServicosService, formatarTelefone } from "src/pages/servicos/servicos.service";

export default defineComponent({
  name: "EscolherPrestadorDialog",
  props: {
    modelValue: { type: Boolean, required: true },
    pedidoUuid: { type: String, required: true },
    titulo: { type: String, required: true },
    rotuloAcao: { type: String, required: true },
  },
  emits: {
    "update:modelValue": (_v: boolean) => true,
    escolher: (_p: PrestadorDisponivel) => true,
  },
  setup(props) {
    const $service = new ServicosService();
    const busca = ref<string | null>("");
    const lista = ref<PrestadorDisponivel[]>([]);
    const carregando = ref(false);
    let pedidoAtual = 0;

    async function buscar() {
      const vez = ++pedidoAtual;
      carregando.value = true;
      const r = await $service.prestadoresDisponiveis(props.pedidoUuid, busca.value?.trim() ?? "");
      if (vez !== pedidoAtual) return; // uma busca mais nova já saiu
      lista.value = r ?? [];
      carregando.value = false;
    }

    return { busca, lista, carregando, buscar, formatarTelefone };
  },
});
</script>
