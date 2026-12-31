<!-- Trajeto: dois cartões (A partida, B chegada) ligados pela distância. -->
<template>
  <div class="text-body2 text-grey-8">
    Informe <b>de onde sai</b> e <b>para onde vai</b>. Só quem você contratar vê
    os pontos exatos.
  </div>

  <q-card flat bordered :class="['ponto', `ponto--${estadoPartida}`]">
    <q-card-section class="row items-center no-wrap q-pb-sm">
      <q-avatar
        size="40px"
        color="positive"
        text-color="white"
        class="text-weight-bold"
        >A</q-avatar
      >
      <div class="col q-ml-md">
        <div class="text-subtitle1 text-weight-bold">Local de partida</div>
        <div class="text-caption text-grey-7">De onde vai sair</div>
      </div>
      <q-chip dense v-bind="CHIP_ESTADO[estadoPartida]" class="q-mr-none" />
    </q-card-section>
    <q-card-section v-if="coordenadas" class="q-py-none text-body2">
      <div v-if="enderecoPartida">
        <q-icon name="home" class="q-mr-xs" />{{
          textoEndereco(enderecoPartida)
        }}
      </div>
      <q-spinner v-if="buscandoCidade" size="16px" color="primary" />
      <template v-else-if="cidadeDoLocal">
        <q-icon name="location_city" class="q-mr-xs" />{{
          cidadeDoLocal.nome
        }}
        - {{ cidadeDoLocal.uf }}
      </template>
      <div v-else-if="cidadeDoLocal === null" class="text-negative">
        <q-icon name="error_outline" class="q-mr-xs" />Fica fora da área
        atendida. Ajuste o ponto.
      </div>
      <salvar-local
        :ponto="coordenadas"
        :endereco="enderecoPartida"
        :dialogo="locaisSalvos"
        class="q-mt-xs block"
      />
    </q-card-section>
    <q-card-section class="row q-col-gutter-sm">
      <div class="col-6">
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="home"
          label="Endereço"
          class="full-width botao-grande"
          @click="informarEnderecoPartida"
        />
      </div>
      <div class="col-6">
        <q-btn
          outline
          no-caps
          color="primary"
          icon="map"
          :icon-right="coordenadas ? 'edit' : undefined"
          :label="coordenadas ? 'Ajustar' : 'No mapa'"
          class="full-width botao-grande"
          @click="emit('abrirMapaPartida')"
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
          @click="escolherPartidaSalva"
        />
      </div>
    </q-card-section>
  </q-card>

  <div class="conector row items-center no-wrap">
    <div class="conector-linha" />
    <div
      class="q-ml-md text-body2"
      :class="
        distancia !== null ? 'text-primary text-weight-bold' : 'text-grey-7'
      "
    >
      <q-icon name="south" class="q-mr-xs" />{{
        distancia !== null
          ? `Aproximadamente ${formatarKm(distancia)}${paradasDoPedido.length > 1 ? " no total, nesta ordem" : ""}`
          : "Marque a partida e o destino para ver a distância"
      }}
    </div>
  </div>

  <lista-paradas
    v-if="variosDestinos"
    v-model="paradas"
    :partida="coordenadas"
    :maximo="maximoDestinos"
    :nome-plano="sessao.planoCliente?.nome ?? null"
  />
  <q-card v-else flat bordered :class="['ponto', `ponto--${estadoChegada}`]">
    <q-card-section class="row items-center no-wrap q-pb-sm">
      <q-avatar
        size="40px"
        color="negative"
        text-color="white"
        class="text-weight-bold"
        >B</q-avatar
      >
      <div class="col q-ml-md">
        <div class="text-subtitle1 text-weight-bold">Local de chegada</div>
        <div class="text-caption text-grey-7">Para onde vai</div>
      </div>
      <q-chip dense v-bind="CHIP_ESTADO[estadoChegada]" class="q-mr-none" />
    </q-card-section>
    <q-card-section v-if="destino" class="q-py-none text-body2">
      <div v-if="enderecoChegada">
        <q-icon name="home" class="q-mr-xs" />{{
          textoEndereco(enderecoChegada)
        }}
      </div>
      <q-spinner v-if="buscandoCidadeDestino" size="16px" color="primary" />
      <template v-else-if="cidadeDoDestino">
        <q-icon name="location_city" class="q-mr-xs" />{{
          cidadeDoDestino.nome
        }}
        - {{ cidadeDoDestino.uf }}
      </template>
      <template v-else-if="cidadeDoDestino === null">
        <q-icon name="location_city" class="q-mr-xs" />Fora das cidades
        atendidas (pode)
      </template>
      <salvar-local
        :ponto="destino"
        :endereco="enderecoChegada"
        :dialogo="locaisSalvos"
        class="q-mt-xs block"
      />
    </q-card-section>
    <q-card-section class="row q-col-gutter-sm">
      <div class="col-6">
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="home"
          label="Endereço"
          class="full-width botao-grande"
          @click="informarEnderecoChegada"
        />
      </div>
      <div class="col-6">
        <q-btn
          outline
          no-caps
          color="primary"
          icon="map"
          :icon-right="destino ? 'edit' : undefined"
          :label="destino ? 'Ajustar' : 'No mapa'"
          class="full-width botao-grande"
          @click="abrirMapaChegada"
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
          @click="escolherChegadaSalva"
        />
      </div>
    </q-card-section>
  </q-card>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type EnderecoTrajeto from "components/EnderecoTrajeto.vue";
import ListaParadas from "components/ListaParadas.vue";
import type LocaisSalvos from "components/LocaisSalvos.vue";
import type MapaLocal from "components/MapaLocal.vue";
import SalvarLocal from "components/SalvarLocal.vue";
import {
  textoEndereco,
  type EnderecoDigitado,
} from "src/@modules/servicos/geocodificar";
import { formatarKm } from "src/@modules/servicos/localizacao";
import { useSessaoStore } from "src/stores/sessao";
import { useNovoPedido } from "./useNovoPedido";

const props = defineProps<{
  mapa: InstanceType<typeof MapaLocal> | null;
  dialogoEndereco: InstanceType<typeof EnderecoTrajeto> | null;
  locaisSalvos: InstanceType<typeof LocaisSalvos> | null;
}>();
/** Marcar a partida no mapa é igual a marcar o local de um serviço sem trajeto: quem faz é o passo. */
const emit = defineEmits<{ abrirMapaPartida: [] }>();

const sessao = useSessaoStore();

const { variosDestinos, localDoPedido } = useNovoPedido();

const {
  coordenadas,
  cidadeDoLocal,
  buscandoCidade,
  enderecoPartida,
  maximoDestinos,
  paradas,
  paradasDoPedido,
  destino,
  enderecoChegada,
  cidadeDoDestino,
  buscandoCidadeDestino,
  distancia,
  sugestaoPartida,
  aplicarPartida,
  aplicarChegada,
} = localDoPedido;

type EstadoPonto = "pendente" | "buscando" | "fora" | "ok";
const CHIP_ESTADO: Record<
  EstadoPonto,
  { label: string; icon: string; color: string; textColor: string }
> = {
  pendente: {
    label: "Falta marcar",
    icon: "priority_high",
    color: "orange-2",
    textColor: "primary",
  },
  buscando: {
    label: "Conferindo",
    icon: "hourglass_empty",
    color: "grey-3",
    textColor: "grey-8",
  },
  fora: {
    label: "Fora da área",
    icon: "error_outline",
    color: "red-1",
    textColor: "negative",
  },
  ok: {
    label: "Marcado",
    icon: "check",
    color: "positive",
    textColor: "white",
  },
};
const estadoPartida = computed<EstadoPonto>(() => {
  if (!coordenadas.value) return "pendente";
  if (buscandoCidade.value) return "buscando";
  return cidadeDoLocal.value === null ? "fora" : "ok";
});
// A chegada pode ficar fora da área: marcada já basta.
const estadoChegada = computed<EstadoPonto>(() =>
  destino.value ? "ok" : "pendente",
);

async function abrirMapaChegada() {
  // Sem chegada ainda, o mapa abre na localização atual da pessoa.
  aplicarChegada(
    await props.mapa?.abrir(destino.value, "Local de chegada", {
      inicial: enderecoChegada.value,
    }),
  );
}

/** Pede o endereço, acha o ponto dele e abre o mapa ali para a pessoa confirmar; null se ela desistiu. */
async function pedirEndereco(
  rotulo: string,
  inicial: Partial<EnderecoDigitado> | null,
) {
  const achado = await props.dialogoEndereco?.abrir(rotulo, inicial);
  if (!achado) return null;
  return props.mapa?.abrir(achado.ponto, rotulo, {
    endereco: achado.endereco,
  });
}

async function escolherPartidaSalva() {
  aplicarPartida(await props.locaisSalvos?.escolher());
}

async function escolherChegadaSalva() {
  aplicarChegada(await props.locaisSalvos?.escolher());
}

async function informarEnderecoPartida() {
  aplicarPartida(await pedirEndereco("Local de partida", sugestaoPartida()));
}

async function informarEnderecoChegada() {
  aplicarChegada(
    await pedirEndereco("Local de chegada", enderecoChegada.value),
  );
}
</script>

<style scoped>
/* Cartões do trajeto: a borda da esquerda mostra se o ponto já foi marcado. */
.ponto {
  border-left-width: 5px;
  transition: border-color 0.2s;
}
.ponto--pendente {
  border-left-color: var(--q-warning);
}
.ponto--buscando {
  border-left-color: #bdbdbd;
}
.ponto--fora {
  border-left-color: var(--q-negative);
}
.ponto--ok {
  border-left-color: var(--q-positive);
}
/* Liga A e B: linha tracejada alinhada ao centro dos avatares (16px de padding + metade de 40px). */
.conector {
  min-height: 40px;
}
.conector-linha {
  align-self: stretch;
  margin-left: 35px;
  border-left: 3px dashed #bdbdbd;
}
</style>
