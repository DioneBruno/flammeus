<template>
  <div class="column q-gutter-y-md">
    <q-card
      v-for="(p, i) in modelValue"
      :key="p.chave"
      flat
      bordered
      class="parada"
      role="group"
      :aria-label="varias ? `Destino ${i + 1}` : 'Local de chegada'"
    >
      <q-card-section class="row items-center no-wrap q-pb-sm">
        <q-avatar
          size="40px"
          color="negative"
          text-color="white"
          class="text-weight-bold"
          >{{ varias ? i + 1 : "B" }}</q-avatar
        >
        <div class="col q-ml-md endereco">
          <div class="text-subtitle1 text-weight-bold">
            {{ varias ? `Destino ${i + 1}` : "Local de chegada" }}
          </div>
          <div class="text-body2">
            {{
              p.endereco ? textoEndereco(p.endereco) : "Ponto marcado no mapa"
            }}
          </div>
        </div>
        <template v-if="varias">
          <q-btn
            flat
            round
            dense
            icon="arrow_upward"
            :disable="i === 0"
            :aria-label="`Subir destino ${i + 1}`"
            @click="mover(i, -1)"
          />
          <q-btn
            flat
            round
            dense
            icon="arrow_downward"
            :disable="i === modelValue.length - 1"
            :aria-label="`Descer destino ${i + 1}`"
            @click="mover(i, 1)"
          />
          <q-btn
            flat
            round
            dense
            color="negative"
            icon="close"
            :aria-label="`Remover destino ${i + 1}`"
            @click="remover(p.chave)"
          />
        </template>
      </q-card-section>
      <q-card-section class="row q-col-gutter-sm q-py-none">
        <div class="col-6">
          <q-btn
            outline
            no-caps
            color="primary"
            icon="home"
            label="Endereço"
            class="full-width"
            @click="editarEndereco(p)"
          />
        </div>
        <div class="col-6">
          <q-btn
            outline
            no-caps
            color="primary"
            icon="map"
            icon-right="edit"
            label="Ajustar"
            class="full-width"
            @click="ajustarNoMapa(p)"
          />
        </div>
        <div class="col-12">
          <q-btn
            outline
            no-caps
            color="primary"
            icon="star"
            label="Salvos"
            class="full-width"
            @click="trocarPorSalvo(p)"
          />
        </div>
        <div class="col-12 salvar">
          <salvar-local
            :ponto="p.ponto"
            :endereco="p.endereco"
            :dialogo="locaisSalvos"
          />
        </div>
      </q-card-section>
      <q-expansion-item
        label="Quem recebe (opcional)"
        :caption="p.recebedorNome || undefined"
        icon="person"
        class="q-mt-sm"
        :header-class="
          telefoneInvalido(p.recebedorTelefone) ? 'text-negative' : ''
        "
      >
        <div class="column q-gutter-y-sm q-pa-md">
          <q-input
            :model-value="p.recebedorNome"
            outlined
            dense
            label="Nome de quem recebe"
            maxlength="150"
            @update:model-value="
              (v) => mudar(p.chave, { recebedorNome: String(v ?? '') })
            "
          />
          <q-input
            :model-value="p.recebedorTelefone"
            outlined
            dense
            label="Telefone com DDD"
            type="tel"
            maxlength="20"
            :error="telefoneInvalido(p.recebedorTelefone)"
            error-message="Informe o DDD e o número"
            hide-bottom-space
            @update:model-value="
              (v) => mudar(p.chave, { recebedorTelefone: String(v ?? '') })
            "
          />
          <q-input
            :model-value="p.observacao"
            outlined
            dense
            autogrow
            label="Observação para a entrega"
            maxlength="300"
            @update:model-value="
              (v) => mudar(p.chave, { observacao: String(v ?? '') })
            "
          />
        </div>
      </q-expansion-item>
    </q-card>

    <q-card
      v-if="modelValue.length < maximo"
      flat
      bordered
      class="parada parada--nova"
    >
      <q-card-section class="q-pb-sm">
        <div class="text-subtitle1 text-weight-bold">
          {{
            maximo === 1
              ? "Local de chegada"
              : modelValue.length
                ? "Adicionar destino"
                : "Primeiro destino"
          }}
        </div>
        <div v-if="maximo > 1" class="text-caption text-grey-7">
          Na ordem em que devem ser feitos.
        </div>
      </q-card-section>
      <q-card-section class="row q-col-gutter-sm q-pt-none">
        <div class="col-6">
          <q-btn
            unelevated
            no-caps
            color="primary"
            icon="home"
            label="Endereço"
            class="full-width botao-grande"
            @click="adicionarPeloEndereco"
          />
        </div>
        <div class="col-6">
          <q-btn
            outline
            no-caps
            color="primary"
            icon="map"
            label="No mapa"
            class="full-width botao-grande"
            @click="adicionarNoMapa"
          />
        </div>
        <div class="col-12">
          <q-btn
            outline
            no-caps
            color="primary"
            icon="star"
            label="Salvos"
            class="full-width"
            @click="adicionarSalvo"
          />
        </div>
      </q-card-section>
    </q-card>

    <div v-if="varias" class="text-body2 text-grey-8">
      {{ modelValue.length }} de {{ maximo }} do plano {{ nomePlano }}
      <div
        v-if="modelValue.length >= maximo"
        :class="modelValue.length > maximo ? 'text-negative' : ''"
      >
        Seu plano permite até {{ maximo }} destinos por pedido
      </div>
    </div>

    <mapa-local ref="mapa" />
    <endereco-trajeto ref="dialogo" />
    <locais-salvos ref="locaisSalvos" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import EnderecoTrajeto from "components/EnderecoTrajeto.vue";
import LocaisSalvos from "components/LocaisSalvos.vue";
import MapaLocal from "components/MapaLocal.vue";
import SalvarLocal from "components/SalvarLocal.vue";
import {
  sugestaoDoPonto,
  textoEndereco,
  type EnderecoDigitado,
  type LocalEscolhido,
} from "src/@modules/servicos/geocodificar";
import type { Coordenadas } from "src/@modules/servicos/localizacao";
import {
  novaParada,
  telefoneInvalido,
  type ParadaForm,
} from "src/@modules/servicos/paradas";
import { pedidoHttp } from "src/@modules/servicos/pedido.http";

const ROTULO = "Local do destino";

/** Destinos de um pedido, em ordem. Sem plano (`maximo` 1), é só o local de chegada. */
const props = defineProps<{
  modelValue: ParadaForm[];
  partida: Coordenadas | null;
  maximo: number;
  nomePlano: string | null;
}>();
const emit = defineEmits<{ "update:modelValue": [paradas: ParadaForm[]] }>();

const mapa = ref<InstanceType<typeof MapaLocal> | null>(null);
const dialogo = ref<InstanceType<typeof EnderecoTrajeto> | null>(null);
const locaisSalvos = ref<InstanceType<typeof LocaisSalvos> | null>(null);
/** O plano pode ter diminuído com a lista pronta: os destinos a mais continuam à vista, para a pessoa escolher quais tirar. */
const varias = computed(() => props.maximo > 1 || props.modelValue.length > 1);

function mudar(chave: string, mudanca: Partial<ParadaForm>) {
  emit(
    "update:modelValue",
    props.modelValue.map((p) => (p.chave === chave ? { ...p, ...mudanca } : p)),
  );
}

function mover(i: number, passo: 1 | -1) {
  const lista = [...props.modelValue];
  const [parada] = lista.splice(i, 1);
  if (parada) lista.splice(i + passo, 0, parada);
  emit("update:modelValue", lista);
}

function remover(chave: string) {
  emit(
    "update:modelValue",
    props.modelValue.filter((p) => p.chave !== chave),
  );
}

function adicionar(local: LocalEscolhido): ParadaForm {
  const nova = novaParada(local.ponto, local.endereco);
  emit("update:modelValue", [...props.modelValue, nova]);
  return nova;
}

/** Pede o endereço, acha o ponto e abre o mapa ali para a pessoa confirmar; null se ela desistiu. */
async function pedirEndereco(inicial: EnderecoDigitado | null) {
  const achado = await dialogo.value?.abrir(ROTULO, inicial);
  if (!achado) return null;
  return (
    (await mapa.value?.abrir(achado.ponto, ROTULO, {
      endereco: achado.endereco,
    })) ?? null
  );
}

/** Ponto marcado direto no mapa: a pessoa completa o endereço, ou pula e vai só o ponto (que já está na lista). */
async function completar(
  chave: string,
  ponto: Coordenadas,
  anterior: EnderecoDigitado | null,
) {
  // O diálogo abre na hora e se preenche quando a busca responder: abrir depois apagaria o que a pessoa já digitasse.
  const busca = pedidoHttp
    .cidadeDoLocal(ponto)
    .then((r) => r.cidade ?? undefined)
    .catch(() => undefined)
    .then((atendida) => sugestaoDoPonto(ponto, atendida, anterior));
  const endereco = await dialogo.value?.completar("Complete o endereço", busca);
  if (endereco) mudar(chave, { endereco });
}

async function adicionarPeloEndereco() {
  const local = await pedirEndereco(null);
  if (local) adicionar(local);
}

async function adicionarNoMapa() {
  // As entregas costumam ficar perto da partida.
  const local = await mapa.value?.abrir(props.partida, ROTULO);
  if (!local) return;
  const { chave } = adicionar(local);
  if (!local.endereco) await completar(chave, local.ponto, null);
}

async function adicionarSalvo() {
  const local = await locaisSalvos.value?.escolher();
  if (local) adicionar(local);
}

/** Troca só o local: quem recebe e a observação ficam. */
async function trocarPorSalvo(p: ParadaForm) {
  const local = await locaisSalvos.value?.escolher();
  if (local) mudar(p.chave, local);
}

async function editarEndereco(p: ParadaForm) {
  const local = await pedirEndereco(p.endereco);
  if (local) mudar(p.chave, local);
}

async function ajustarNoMapa(p: ParadaForm) {
  const local = await mapa.value?.abrir(p.ponto, ROTULO, {
    inicial: p.endereco,
  });
  if (!local) return;
  // Sem endereço, o ponto novo pode ser em outro lugar: o digitado antes deixa de valer.
  mudar(p.chave, local);
  if (!local.endereco) await completar(p.chave, local.ponto, p.endereco);
}
</script>

<style scoped>
.parada {
  border-left: 5px solid var(--q-positive);
}
.salvar:empty {
  display: none;
}
.parada--nova {
  border-left-color: var(--q-warning);
}
.endereco {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
