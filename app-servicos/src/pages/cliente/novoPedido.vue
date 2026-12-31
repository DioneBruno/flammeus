<template>
  <q-page class="pagina">
    <div class="row items-center q-mb-sm">
      <q-btn flat round icon="arrow_back" aria-label="Voltar" @click="voltar" />
      <div class="text-h6">Pedir um serviço</div>
    </div>

    <q-stepper
      v-model="passo"
      vertical
      flat
      animated
      color="primary"
      class="passos bg-transparent"
    >
      <q-step
        :name="1"
        title="Que serviço você precisa?"
        :caption="servicoEscolhido?.caminho"
        icon="category"
        :done="passo > 1"
      >
        <passo-servico />
      </q-step>

      <q-step
        v-if="!pulaDetalhes"
        :name="2"
        :title="pedeTrajeto ? 'Detalhes do pedido' : 'Conte o que você precisa'"
        :icon="aceitaMidia ? 'mic' : 'edit_note'"
        :done="passo > 2"
      >
        <passo-detalhes />
      </q-step>

      <q-step
        :name="3"
        :title="pedeTrajeto ? 'Trajeto' : 'Onde'"
        :icon="pedeTrajeto ? 'route' : 'place'"
        :done="passo > 3"
      >
        <passo-local
          :mapa="mapa"
          :dialogo-endereco="dialogoEndereco"
          :locais-salvos="locaisSalvos"
        />
      </q-step>

      <q-step :name="4" title="Quando" icon="schedule">
        <passo-quando />
      </q-step>
    </q-stepper>
    <mapa-local ref="mapa" />
    <endereco-trajeto ref="dialogoEndereco" />
    <locais-salvos ref="locaisSalvos" />
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import EnderecoTrajeto from "components/EnderecoTrajeto.vue";
import LocaisSalvos from "components/LocaisSalvos.vue";
import MapaLocal from "components/MapaLocal.vue";
import { useCatalogoStore } from "src/stores/catalogo";
import { useLocaisSalvosStore } from "src/stores/locaisSalvos";
import { useSessaoStore } from "src/stores/sessao";
import PassoDetalhes from "./novoPedido/PassoDetalhes.vue";
import PassoLocal from "./novoPedido/PassoLocal.vue";
import PassoQuando from "./novoPedido/PassoQuando.vue";
import PassoServico from "./novoPedido/PassoServico.vue";
import { criarNovoPedido } from "./novoPedido/useNovoPedido";

const router = useRouter();
const route = useRoute();
const catalogo = useCatalogoStore();
const sessao = useSessaoStore();

const mapa = ref<InstanceType<typeof MapaLocal> | null>(null);
const dialogoEndereco = ref<InstanceType<typeof EnderecoTrajeto> | null>(null);
const locaisSalvos = ref<InstanceType<typeof LocaisSalvos> | null>(null);

const {
  passo,
  passoAntesDoLocal,
  carregandoCategorias,
  categorias,
  categoriaAbertaUuid,
  servicoUuid,
  servicoEscolhido,
  escolherServico,
  pedeTrajeto,
  aceitaMidia,
  pulaDetalhes,
  carregarLimites,
} = criarNovoPedido();

onMounted(async () => {
  void carregarLimites();
  // O plano pode ter mudado no painel desde que o app abriu.
  void sessao.carregarEu();
  // Só para saber o que já está salvo: se falhar, a lista tenta de novo ao abrir.
  void useLocaisSalvosStore()
    .carregar()
    .catch(() => undefined);
  try {
    await catalogo.garantir();
    // Vindo da vitrine com um serviço escolhido: já começa no passo 2 (no 3, se o serviço não aceita mídia).
    // Vindo do início com `?categoria=`: fica no passo 1 com a categoria aberta. Uuid oculto/inválido fica
    // no passo 1, sem erro.
    const escolhido = route.query.servico;
    const categoria = route.query.categoria;
    if (typeof escolhido === "string") {
      servicoUuid.value = escolhido;
      if (servicoEscolhido.value) escolherServico(escolhido);
      else servicoUuid.value = "";
    } else if (
      typeof categoria === "string" &&
      categorias.value.some((c) => c.uuid === categoria)
    ) {
      categoriaAbertaUuid.value = categoria;
    }
  } catch {
    // o erro já foi mostrado
  } finally {
    carregandoCategorias.value = false;
  }
});

function voltar() {
  if (passo.value === 3) passo.value = passoAntesDoLocal.value;
  else if (passo.value > 1) passo.value -= 1;
  else void router.back();
}
</script>

<style scoped>
/* O stepper vertical do Quasar recua o conteúdo (60px + 24px); aqui ele usa a largura toda da página. */
.passos {
  padding: 0;
}
.passos :deep(.q-stepper__tab) {
  padding: 8px 0;
}
.passos :deep(.q-stepper__step-inner) {
  padding: 8px 0 16px;
}
/* Sem o recuo, a linha que liga os passos passaria por cima do conteúdo. */
.passos :deep(.q-stepper__dot)::before,
.passos :deep(.q-stepper__dot)::after {
  display: none;
}
</style>
