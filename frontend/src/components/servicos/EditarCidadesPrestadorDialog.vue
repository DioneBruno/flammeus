<template>
  <q-dialog :model-value="modelValue" persistent @update:model-value="(v: boolean) => $emit('update:modelValue', v)" @before-show="preencher">
    <q-card style="width: 520px; max-width: 95vw">
      <q-card-section class="q-pb-none">
        <p class="text-h6 q-ma-none">Editar cidades atendidas</p>
      </q-card-section>
      <q-card-section>
        <q-select
          :model-value="null"
          filled
          use-input
          input-debounce="300"
          label="Adicionar cidade"
          :options="opcoes"
          :option-label="(m) => (m ? `${m.nome} - ${m.uf}` : '')"
          option-value="ibge"
          :disable="cidades.length >= MAX_CIDADES"
          :hint="cidades.length >= MAX_CIDADES ? `O máximo é ${MAX_CIDADES} cidades` : undefined"
          @filter="filtrar"
          @update:model-value="adicionar"
        >
          <template #no-option>
            <q-item>
              <q-item-section class="text-grey">{{ buscou ? "Nenhuma cidade encontrada" : "Digite ao menos 2 letras do nome" }}</q-item-section>
            </q-item>
          </template>
        </q-select>
        <div class="q-mt-md scroll" style="max-height: 40vh">
          <q-chip v-for="c in cidades" :key="c.ibge" removable :label="`${c.nome}/${c.uf}`" @remove="remover(c.ibge)" />
          <div v-if="!cidades.length" class="text-grey-6">Escolha ao menos uma cidade</div>
        </div>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn v-close-popup flat no-caps label="Cancelar" color="grey-7" />
        <q-btn unelevated no-caps label="Salvar" color="primary" :disable="!cidades.length" @click="salvar" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script lang="ts">
import { defineComponent, ref, type PropType } from "vue";
import type { Municipio } from "src/@modules/servicos/cidade.http";
import type { PrestadorDetalhe } from "src/@modules/servicos/prestador.http";
import { ServicosService } from "src/pages/servicos/servicos.service";

/** Mesmo limite do backend. */
const MAX_CIDADES = 50;

export default defineComponent({
  name: "EditarCidadesPrestadorDialog",
  props: {
    modelValue: { type: Boolean, required: true },
    prestador: { type: Object as PropType<PrestadorDetalhe>, required: true },
  },
  emits: {
    "update:modelValue": (_v: boolean) => true,
    salvo: () => true,
  },
  setup(props, { emit }) {
    const $service = new ServicosService();
    const cidades = ref<Municipio[]>([]);
    const opcoes = ref<Municipio[]>([]);
    const buscou = ref(false);

    function preencher() {
      cidades.value = props.prestador.cidades.map((c) => ({ ...c }));
      opcoes.value = [];
      buscou.value = false;
    }

    function filtrar(texto: string, update: (fn: () => void) => void) {
      if (texto.trim().length < 2) {
        update(() => {
          opcoes.value = [];
          buscou.value = false;
        });
        return;
      }
      void $service.buscarMunicipios(texto).then((lista) =>
        update(() => {
          const ja = new Set(cidades.value.map((c) => c.ibge));
          opcoes.value = (lista ?? []).filter((m) => !ja.has(m.ibge));
          buscou.value = true;
        }),
      );
    }

    function adicionar(cidade: Municipio | null) {
      if (cidade && !cidades.value.some((c) => c.ibge === cidade.ibge)) cidades.value.push(cidade);
    }

    function remover(ibge: number) {
      cidades.value = cidades.value.filter((c) => c.ibge !== ibge);
    }

    async function salvar() {
      const ibges = cidades.value.map((c) => c.ibge);
      if (!(await $service.alterarCidadesPrestador(props.prestador.uuid, ibges))) return;
      emit("update:modelValue", false);
      emit("salvo");
    }

    return { MAX_CIDADES, cidades, opcoes, buscou, preencher, filtrar, adicionar, remover, salvar };
  },
});
</script>
