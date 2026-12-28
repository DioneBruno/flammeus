<template>
  <q-dialog :model-value="modelValue" persistent @update:model-value="(v: boolean) => $emit('update:modelValue', v)" @before-show="abrir">
    <q-card style="width: 600px; max-width: 95vw">
      <q-card-section class="q-pb-none">
        <p class="text-h6 q-ma-none">Editar serviços</p>
        <div class="text-caption" :class="marcados.size > MAX_SERVICOS ? 'text-negative' : 'text-grey-7'">{{ contador }}</div>
        <q-input v-model="busca" dense outlined clearable label="Buscar serviço" class="q-mt-sm">
          <template v-slot:prepend><q-icon name="search" /></template>
        </q-input>
      </q-card-section>

      <q-card-section style="height: 50vh" class="scroll">
        <div v-if="carregando" class="text-center q-pa-md"><q-spinner color="primary" size="28px" /></div>
        <div v-else-if="!arvore.length" class="text-grey-7 text-center q-pa-md">Nenhum serviço disponível</div>

        <!-- Buscando: lista direta, com o caminho de cada serviço. -->
        <template v-else-if="termo">
          <div v-if="!encontrados.length" class="text-grey-7 text-center q-pa-md">Nenhum serviço encontrado</div>
          <q-item v-for="s in encontrados" :key="s.value" tag="label" dense class="q-px-none">
            <q-item-section side>
              <q-checkbox :model-value="marcados.has(s.value)" @update:model-value="alternar([s.value])" />
            </q-item-section>
            <q-item-section>
              <q-item-label>{{ s.label }}</q-item-label>
              <q-item-label caption>{{ s.caminho }}</q-item-label>
            </q-item-section>
          </q-item>
        </template>

        <q-list v-else bordered separator class="rounded-borders">
          <q-expansion-item v-for="c in arvore" :key="c.uuid">
            <template #header>
              <q-item-section side @click.stop @keydown.stop @keyup.stop>
                <q-checkbox
                  :model-value="estado(c.servicos)"
                  :toggle-indeterminate="false"
                  :aria-label="`Marcar todos os serviços de ${c.nome}`"
                  @update:model-value="alternar(c.servicos)"
                />
              </q-item-section>
              <q-item-section>
                <q-item-label class="text-weight-medium">{{ c.nome }}</q-item-label>
                <q-item-label caption>{{ quantos(c.servicos) }} de {{ c.servicos.length }}</q-item-label>
              </q-item-section>
            </template>
            <div class="q-pl-md q-pb-sm">
              <div v-for="g in c.grupos" :key="g.uuid" class="q-mt-xs">
                <q-checkbox
                  :model-value="estado(g.uuids)"
                  :toggle-indeterminate="false"
                  :label="g.nome"
                  class="text-weight-medium"
                  @update:model-value="alternar(g.uuids)"
                />
                <div class="column q-pl-lg">
                  <q-checkbox
                    v-for="s in g.servicos"
                    :key="s.uuid"
                    dense
                    class="q-py-xs"
                    :model-value="marcados.has(s.uuid)"
                    :label="s.nome"
                    @update:model-value="alternar([s.uuid])"
                  />
                </div>
              </div>
            </div>
          </q-expansion-item>
        </q-list>
      </q-card-section>

      <q-card-actions align="right">
        <q-btn v-close-popup flat no-caps label="Cancelar" color="grey-7" />
        <q-btn unelevated no-caps label="Salvar" color="primary" :disable="!marcados.size || marcados.size > MAX_SERVICOS" @click="salvar" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script lang="ts">
import { computed, defineComponent, ref, type PropType } from "vue";
import type { CategoriaNo } from "src/@modules/servicos/categoria.http";
import type { PrestadorDetalhe } from "src/@modules/servicos/prestador.http";
import { ServicosService, normalizarBusca, opcoesDaArvore } from "src/pages/servicos/servicos.service";

/** Mesmo limite do backend. */
const MAX_SERVICOS = 300;

/** Só o que o app mostra: categoria, grupo e serviço ativos (o backend recusa os demais). */
function somenteAtivos(categorias: CategoriaNo[]) {
  return categorias
    .filter((c) => c.ativa)
    .map((c) => {
      const grupos = c.grupos
        .filter((g) => g.ativo)
        .map((g) => ({ ...g, servicos: g.servicos.filter((s) => s.ativo) }))
        .filter((g) => g.servicos.length);
      return { ...c, grupos };
    })
    .filter((c) => c.grupos.length);
}

export default defineComponent({
  name: "EditarServicosPrestadorDialog",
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
    const categorias = ref<CategoriaNo[]>([]);
    const carregando = ref(false);
    const busca = ref<string | null>("");
    const marcados = ref(new Set<string>());

    const arvore = computed(() =>
      categorias.value.map((c) => {
        const grupos = c.grupos.map((g) => ({ uuid: g.uuid, nome: g.nome, servicos: g.servicos, uuids: g.servicos.map((s) => s.uuid) }));
        return { uuid: c.uuid, nome: c.nome, grupos, servicos: grupos.flatMap((g) => g.uuids) };
      }),
    );
    const opcoes = computed(() => opcoesDaArvore(categorias.value).servicos);
    const termo = computed(() => normalizarBusca(busca.value ?? ""));
    const encontrados = computed(() => opcoes.value.filter((s) => normalizarBusca(`${s.label} ${s.caminho}`).includes(termo.value)));

    const contador = computed(() => {
      const n = marcados.value.size;
      if (n > MAX_SERVICOS) return `${n} serviços marcados: o máximo é ${MAX_SERVICOS}`;
      if (!n) return "Marque ao menos um serviço";
      return n === 1 ? "1 serviço marcado" : `${n} serviços marcados`;
    });

    async function abrir() {
      busca.value = "";
      marcados.value = new Set();
      categorias.value = [];
      carregando.value = true;
      categorias.value = somenteAtivos((await $service.listarCategorias()) ?? []);
      const disponiveis = new Set(opcoes.value.map((s) => s.value));
      marcados.value = new Set(props.prestador.servicos.map((s) => s.uuid).filter((u) => disponiveis.has(u)));
      carregando.value = false;
    }

    const quantos = (uuids: string[]) => uuids.filter((u) => marcados.value.has(u)).length;

    /** true = todos, false = nenhum, null = parte (caixa em estado parcial). */
    function estado(uuids: string[]) {
      const n = quantos(uuids);
      if (n === 0) return false;
      return n === uuids.length ? true : null;
    }

    /** Tudo marcado → desmarca; nada ou parte → marca tudo. */
    function alternar(uuids: string[]) {
      const novo = new Set(marcados.value);
      const tirar = estado(uuids) === true;
      for (const u of uuids) {
        if (tirar) novo.delete(u);
        else novo.add(u);
      }
      marcados.value = novo;
    }

    async function salvar() {
      if (!(await $service.alterarServicosPrestador(props.prestador.uuid, [...marcados.value]))) return;
      emit("update:modelValue", false);
      emit("salvo");
    }

    return { MAX_SERVICOS, arvore, carregando, busca, termo, encontrados, marcados, contador, abrir, quantos, estado, alternar, salvar };
  },
});
</script>
