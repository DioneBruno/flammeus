<template>
  <q-form class="column q-gutter-y-md" @submit.prevent="irParaQuando">
    <trajeto-novo-pedido
      v-if="pedeTrajeto"
      :mapa="mapa"
      :dialogo-endereco="dialogoEndereco"
      :locais-salvos="locaisSalvos"
      @abrir-mapa-partida="abrirMapa"
    />

    <template v-else>
      <q-btn
        outline
        no-caps
        color="primary"
        icon="star"
        label="Salvos"
        class="botao-grande"
        @click="escolherSalvo"
      />
      <q-tabs
        v-model="abaLocal"
        no-caps
        inline-label
        align="justify"
        active-color="primary"
        indicator-color="primary"
        class="text-grey-7"
      >
        <q-tab name="mapa" icon="map" label="No mapa" />
        <q-tab name="endereco" icon="home" label="Endereço" />
      </q-tabs>

      <div v-if="abaLocal === 'mapa'">
        <div class="text-caption text-grey-7 q-mb-sm">
          Use sua localização ou marque o ponto no mapa. Só quem você contratar
          vê o ponto exato.
        </div>
        <div class="column q-gutter-y-sm q-mb-md">
          <q-btn
            outline
            no-caps
            color="primary"
            icon="map"
            label="Informar no mapa"
            class="botao-grande"
            @click="abrirMapa"
          />
        </div>
        <div class="row q-gutter-x-md">
          <q-btn
            v-if="coordenadas && cidadeDoLocal !== null"
            flat
            dense
            no-caps
            color="primary"
            icon="edit"
            :label="enderecoPartida ? 'Editar endereço' : 'Informar endereço'"
            @click="editarEndereco"
          />
          <q-btn
            v-if="local.latitude || local.longitude"
            flat
            dense
            no-caps
            color="grey-8"
            icon="close"
            label="Limpar"
            @click="limparLocal"
          />
          <salvar-local
            :ponto="coordenadas"
            :endereco="enderecoPartida"
            :dialogo="locaisSalvos"
          />
        </div>
        <div v-if="coordenadas" class="q-mt-sm">
          <div v-if="enderecoPartida">
            <q-icon name="home" class="q-mr-xs" />{{
              textoEndereco(enderecoPartida)
            }}
          </div>
          <q-spinner
            v-if="buscandoCidade"
            size="16px"
            color="primary"
            class="q-mr-xs"
          />
          <template v-else-if="cidadeDoLocal">
            <q-icon
              name="location_city"
              color="positive"
              class="q-mr-xs"
            />Cidade: {{ cidadeDoLocal.nome }} - {{ cidadeDoLocal.uf }}
          </template>
          <div v-else-if="cidadeDoLocal === null" class="text-negative">
            <q-icon name="error_outline" class="q-mr-xs" />O local marcado fica
            fora da área atendida. Ajuste o ponto ou use a aba Endereço.
          </div>
        </div>
      </div>

      <template v-else>
        <campo-cep v-model="endereco.cep" @achado="preencherPeloCep" />
        <seletor-cidade
          v-model="cidade"
          :rules="[(v: unknown) => !!v || 'Escolha a cidade']"
        />
        <q-input
          v-model="endereco.bairro"
          outlined
          label="Bairro"
          maxlength="80"
          :rules="[(v: string) => !!v?.trim() || 'Informe o bairro']"
          lazy-rules
        />
        <q-input
          v-model="endereco.logradouro"
          outlined
          label="Rua"
          maxlength="150"
          :rules="[(v: string) => !!v?.trim() || 'Informe a rua']"
          lazy-rules
        />
        <div class="row q-col-gutter-sm">
          <div class="col-5">
            <q-input
              v-model="endereco.numero"
              outlined
              label="Número"
              maxlength="20"
            />
          </div>
          <div class="col-7">
            <q-input
              v-model="endereco.complemento"
              outlined
              label="Complemento"
              maxlength="80"
            />
          </div>
        </div>
        <q-btn
          v-if="enderecoCompleto"
          flat
          dense
          no-caps
          color="primary"
          icon="star_border"
          label="Salvar este local"
          class="self-start"
          :loading="localizando"
          @click="salvarEndereco"
        />
      </template>
    </template>

    <!-- Sem mídia não há a etapa de detalhes: o texto vem aqui. -->
    <q-input
      v-if="pulaDetalhes"
      v-model="descricao"
      clearable
      outlined
      autogrow
      stack-label
      lines="2"
      type="textarea"
      label="Detalhes"
      :hint="rotuloDescricao"
      maxlength="5000"
    />

    <q-btn
      type="submit"
      color="secondary"
      text-color="primary"
      unelevated
      no-caps
      label="Continuar"
      class="botao-grande"
    />
    <q-btn
      flat
      no-caps
      color="primary"
      label="Voltar"
      @click="passo = passoAntesDoLocal"
    />
  </q-form>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { Notify } from "quasar";
import CampoCep from "components/CampoCep.vue";
import type EnderecoTrajeto from "components/EnderecoTrajeto.vue";
import type LocaisSalvos from "components/LocaisSalvos.vue";
import type MapaLocal from "components/MapaLocal.vue";
import SalvarLocal from "components/SalvarLocal.vue";
import SeletorCidade from "components/SeletorCidade.vue";
import { digitosCep } from "src/@modules/servicos/cep";
import type { Cidade } from "src/@modules/servicos/cidade.http";
import {
  localizarEndereco,
  sugestaoDoPonto,
  textoEndereco,
  type EnderecoDigitado,
} from "src/@modules/servicos/geocodificar";
import { pedidoHttp } from "src/@modules/servicos/pedido.http";
import TrajetoNovoPedido from "./TrajetoNovoPedido.vue";
import { useNovoPedido } from "./useNovoPedido";

/** Os diálogos ficam na página: continuam valendo se a pessoa sair deste passo e voltar com uma consulta em andamento. */
const props = defineProps<{
  mapa: InstanceType<typeof MapaLocal> | null;
  dialogoEndereco: InstanceType<typeof EnderecoTrajeto> | null;
  locaisSalvos: InstanceType<typeof LocaisSalvos> | null;
}>();

const {
  passo,
  passoAntesDoLocal,
  pedeTrajeto,
  pulaDetalhes,
  descricao,
  rotuloDescricao,
  temConteudo,
  avisarSemConteudo,
  localDoPedido,
} = useNovoPedido();

const {
  local,
  abaLocal,
  coordenadas,
  cidadeDoLocal,
  buscandoCidade,
  enderecoPartida,
  endereco,
  cidade,
  preencherPeloCep,
  limparLocal,
  sugestaoPartida,
  aplicarPartida,
  conferirLocal,
} = localDoPedido;

async function abrirMapa() {
  const anterior = enderecoPartida.value;
  const escolhido = await props.mapa?.abrir(
    coordenadas.value,
    pedeTrajeto.value ? "Local de partida" : "Local do serviço",
    { inicial: sugestaoPartida() },
  );
  aplicarPartida(escolhido);
  // Marcado direto no mapa: a pessoa completa o endereço do ponto (que não muda), ou pula e vai só o ponto.
  if (!escolhido || escolhido.endereco) return;
  const { ponto } = escolhido;
  let atendida: Cidade | null | undefined;
  try {
    atendida = (await pedidoHttp.cidadeDoLocal(ponto)).cidade;
  } catch {
    // Sem resposta, a cidade vem do mapa.
  }
  // Fora da área a tela já pede para ajustar o ponto.
  if (atendida === null) return;
  // Seguiu para a próxima etapa, limpou ou trocou o local (por um salvo) enquanto a cidade era conferida.
  const atual = coordenadas.value;
  if (
    passo.value !== 3 ||
    atual?.latitude !== ponto.latitude ||
    atual.longitude !== ponto.longitude ||
    enderecoPartida.value
  )
    return;
  enderecoPartida.value =
    (await props.dialogoEndereco?.completar(
      "Complete o endereço",
      sugestaoDoPonto(ponto, atendida, anterior),
    )) ?? null;
}

/** Corrige o endereço do ponto já marcado (que não muda); se a pessoa desistir, fica o de antes. */
async function editarEndereco() {
  const ponto = coordenadas.value;
  if (!ponto) return;
  const atual = enderecoPartida.value;
  const editado = await props.dialogoEndereco?.completar(
    atual ? "Editar endereço" : "Complete o endereço",
    atual
      ? Promise.resolve(atual)
      : sugestaoDoPonto(ponto, cidadeDoLocal.value ?? undefined, null),
    !!atual,
  );
  if (editado) enderecoPartida.value = editado;
}

async function escolherSalvo() {
  const escolhido = await props.locaisSalvos?.escolher();
  if (!escolhido) return;
  aplicarPartida(escolhido);
  abaLocal.value = "mapa";
}

/** Endereço da aba Endereço, com o mínimo para achar o ponto dele; null se falta algo. */
const enderecoCompleto = computed<EnderecoDigitado | null>(() => {
  const texto = (v: string | null) => v?.trim() ?? "";
  const cep = digitosCep(endereco.cep ?? "");
  const logradouro = texto(endereco.logradouro);
  const bairro = texto(endereco.bairro);
  if (!cidade.value || !logradouro || !bairro) return null;
  if (cep && cep.length !== 8) return null;
  return {
    cep,
    cidade: cidade.value,
    logradouro,
    numero: texto(endereco.numero),
    complemento: texto(endereco.complemento),
    bairro,
  };
});
const localizando = ref(false);

/** A aba Endereço não tem ponto: acha o do endereço, a pessoa confirma no mapa, e o pedido passa a usar o local salvo. */
async function salvarEndereco() {
  const digitado = enderecoCompleto.value;
  if (!digitado || localizando.value) return;
  const avisar = (type: "warning" | "negative", message: string) =>
    Notify.create({ type, message, position: "top" });
  localizando.value = true;
  let achado;
  try {
    achado = await localizarEndereco(digitado);
  } catch {
    return avisar(
      "negative",
      "Não foi possível buscar o endereço. Tente de novo ou use a aba No mapa.",
    );
  } finally {
    localizando.value = false;
  }
  // Saiu da aba ou da etapa enquanto a busca respondia.
  if (passo.value !== 3 || abaLocal.value !== "endereco") return;
  if (!achado)
    return avisar(
      "negative",
      "Endereço não encontrado. Confira os dados ou use a aba No mapa.",
    );
  if (!achado.achouRua)
    avisar(
      "warning",
      "Não achamos a rua no mapa. Arraste até o local certo.",
    );
  const escolhido = await props.mapa?.abrir(achado.ponto, "Local do serviço", {
    endereco: digitado,
  });
  if (!escolhido || !(await props.locaisSalvos?.salvar(escolhido))) return;
  // Enquanto salvava, a pessoa saiu da aba, escolheu outro local ou corrigiu o endereço: vale o que ela fez.
  if (
    passo.value !== 3 ||
    abaLocal.value !== "endereco" ||
    JSON.stringify(enderecoCompleto.value) !== JSON.stringify(digitado)
  )
    return;
  aplicarPartida(escolhido);
  abaLocal.value = "mapa";
}

function irParaQuando() {
  if (!conferirLocal().ok) return;
  // Sem a etapa de detalhes, o texto fica na etapa 3: confere aqui.
  if (!temConteudo()) return avisarSemConteudo();
  passo.value = 4;
}
</script>
