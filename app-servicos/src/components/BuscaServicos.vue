<template>
  <div class="busca-servicos">
    <q-input
      v-model="termo"
      outlined
      clearable
      bg-color="white"
      color="primary"
      class="campo"
      input-class="text-body1"
      placeholder="Buscar serviços"
      aria-label="Buscar serviço"
      autocomplete="off"
      enterkeyhint="search"
      hint="Descreva o que precisa ser feito"
      :loading="carregando"
      @keydown.enter.prevent="buscarAgora"
    >
      <template #prepend><q-icon name="search" color="primary" /></template>
    </q-input>

    <template v-if="buscando">
      <q-card v-if="erro" flat bordered class="resultados text-grey-8 q-mt-sm q-pa-md">
        Não foi possível buscar os serviços.
        <q-btn flat dense no-caps color="primary" label="Tentar de novo" @click="buscarAgora" />
      </q-card>
      <q-card v-else-if="!resultados" flat bordered class="resultados text-grey-8 q-mt-sm q-pa-md" role="status">
        Buscando...
      </q-card>
      <q-card v-else-if="resultados.length" flat bordered class="resultados q-mt-sm">
        <q-list separator>
          <q-item
            v-for="r in resultados"
            :key="r.servicoUuid"
            clickable
            v-ripple
            @click="escolher(r.servicoUuid)"
          >
            <q-item-section avatar>
              <q-icon :name="r.icone" color="primary" />
            </q-item-section>
            <q-item-section>
              <q-item-label class="text-body1 text-weight-medium">{{
                r.servicoNome
              }}</q-item-label>
              <q-item-label caption>{{ r.caminho }}</q-item-label>
            </q-item-section>
            <q-item-section side
              ><q-icon name="chevron_right" color="primary"
            /></q-item-section>
          </q-item>
        </q-list>
      </q-card>
      <q-card v-else flat bordered class="resultados text-grey-8 q-mt-sm q-pa-md">
        Nenhum serviço encontrado para "{{ texto }}".
      </q-card>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { buscarServicos } from "src/@modules/servicos/buscaServicos";
import type { ResultadoBusca } from "src/@modules/servicos/buscaServicos";
import { useCatalogoStore } from "src/stores/catalogo";

/** Espera depois da última tecla antes de chamar a API. */
const ESPERA_MS = 500;

const emit = defineEmits<{
  escolher: [servicoUuid: string];
  /** Avisa quando a lista de resultados aparece/some (a vitrine esconde a grade enquanto busca). */
  buscando: [ativo: boolean];
}>();

const catalogo = useCatalogoStore();
const termo = ref<string | null>("");
const texto = computed(() => (termo.value ?? "").trim());
/** A busca só começa com 2 letras; antes disso a tela mostra o que estiver embaixo do campo. */
const buscando = computed(() => texto.value.length >= 2);
/** `null` até a primeira resposta; depois, os últimos resultados ficam à vista enquanto a próxima não chega. */
const resultados = ref<ResultadoBusca[] | null>(null);
const carregando = ref(false);
const erro = ref(false);

let espera: ReturnType<typeof setTimeout> | undefined;
let requisicao: AbortController | null = null;

/** Desiste da busca marcada e da que está em andamento: resposta atrasada não troca o resultado. */
function cancelar() {
  clearTimeout(espera);
  requisicao?.abort();
  requisicao = null;
  carregando.value = false;
}

async function buscarAgora() {
  cancelar();
  if (!buscando.value) return;
  const minha = new AbortController();
  requisicao = minha;
  carregando.value = true;
  erro.value = false;
  try {
    const achados = await buscarServicos(texto.value, minha.signal);
    if (requisicao === minha) resultados.value = achados;
  } catch {
    if (requisicao === minha) erro.value = true;
  } finally {
    if (requisicao === minha) carregando.value = false;
  }
}

watch(texto, () => {
  cancelar();
  erro.value = false;
  if (!buscando.value) {
    resultados.value = null;
    return;
  }
  // Um "nenhum serviço encontrado" do termo anterior não vale para o novo.
  if (!resultados.value?.length) resultados.value = null;
  carregando.value = true;
  espera = setTimeout(() => void buscarAgora(), ESPERA_MS);
});

watch(buscando, (ativo) => emit("buscando", ativo));
onBeforeUnmount(cancelar);

/** A API pode achar um serviço mais novo que a árvore guardada no app: atualiza antes, pois o pedido usa a árvore. */
async function escolher(uuid: string) {
  const conhecido = catalogo.categorias.some((c) =>
    c.grupos.some((g) => g.servicos.some((s) => s.uuid === uuid)),
  );
  if (!conhecido) await catalogo.atualizar().catch(() => undefined);
  emit("escolher", uuid);
}
</script>

<style scoped>
.campo :deep(.q-field__control) {
  height: 60px;
  border-radius: 14px;
}
.campo :deep(.q-field__control:before) {
  border-color: var(--borda);
}
.resultados {
  color: var(--q-primary); /* no topo marinho o texto herdado é branco */
  border-radius: 12px;
  max-height: 60vh;
  overflow-y: auto;
}
</style>
