<template>
  <q-form class="column q-gutter-y-md" @submit.prevent="irParaQuando">
    <trajeto-novo-pedido
      v-if="pedeTrajeto"
      :mapa="mapa"
      :dialogo-endereco="dialogoEndereco"
      @abrir-mapa-partida="abrirMapa"
    />

    <template v-else>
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
          :rules="[(v: string) => !!v?.trim() || 'Informe o bairro']"
          lazy-rules
        />
        <q-input
          v-model="endereco.logradouro"
          outlined
          label="Rua"
          :rules="[(v: string) => !!v?.trim() || 'Informe a rua']"
          lazy-rules
        />
        <div class="row q-col-gutter-sm">
          <div class="col-5">
            <q-input v-model="endereco.numero" outlined label="Número" />
          </div>
          <div class="col-7">
            <q-input
              v-model="endereco.complemento"
              outlined
              label="Complemento"
            />
          </div>
        </div>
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
import CampoCep from "components/CampoCep.vue";
import type EnderecoTrajeto from "components/EnderecoTrajeto.vue";
import type MapaLocal from "components/MapaLocal.vue";
import SeletorCidade from "components/SeletorCidade.vue";
import type { Cidade } from "src/@modules/servicos/cidade.http";
import {
  sugestaoDoPonto,
  textoEndereco,
} from "src/@modules/servicos/geocodificar";
import { pedidoHttp } from "src/@modules/servicos/pedido.http";
import TrajetoNovoPedido from "./TrajetoNovoPedido.vue";
import { useNovoPedido } from "./useNovoPedido";

/** Os diálogos ficam na página: continuam valendo se a pessoa sair deste passo e voltar com uma consulta em andamento. */
const props = defineProps<{
  mapa: InstanceType<typeof MapaLocal> | null;
  dialogoEndereco: InstanceType<typeof EnderecoTrajeto> | null;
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
  // Seguiu para a próxima etapa ou limpou o local enquanto a cidade era conferida.
  if (passo.value !== 3 || !coordenadas.value) return;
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

function irParaQuando() {
  if (!conferirLocal().ok) return;
  // Sem a etapa de detalhes, o texto fica na etapa 3: confere aqui.
  if (!temConteudo()) return avisarSemConteudo();
  passo.value = 4;
}
</script>
