<template>
  <div class="trajeto">
    <template v-if="lista">
      <div class="q-mb-sm">
        <q-icon name="route" class="q-mr-xs" />Aproximadamente
        {{ formatarKm(trajeto.distanciaKm) }}{{ lista.length > 1 ? " no total" : "" }}
      </div>
      <paradas-pedido
        :paradas="lista"
        :marcavel="!!marcavel"
        :com-situacao="!!comSituacao"
        :marcando="marcando ?? ''"
        @marcar="(uuid, status, motivo) => $emit('marcar', uuid, status, motivo)"
      />
    </template>
    <!-- Antes de contratar: sem endereço nem ponto. -->
    <div v-else-if="trajeto.paradasQtd > 1">
      <q-icon name="route" class="q-mr-xs" />{{ resumoDeVarias(trajeto) }}
    </div>
    <template v-else>
      <div>
        <q-icon name="route" class="q-mr-xs" />Aproximadamente
        {{ formatarKm(trajeto.distanciaKm) }}
      </div>
      <div class="q-mt-xs">
        <q-icon name="flag" class="q-mr-xs" />Chegada: {{ textoChegada }}
      </div>
      <template v-if="chegada">
        <a
          :href="linkMapaCoordenadas(chegada)"
          target="_blank"
          rel="noopener"
          class="block q-mt-xs text-primary"
        >
          <q-icon name="map" class="q-mr-xs" />Ver a chegada no mapa
        </a>
        <a
          v-if="partida"
          :href="linkRota(partida, chegada)"
          target="_blank"
          rel="noopener"
          class="block q-mt-xs text-primary"
        >
          <q-icon name="directions" class="q-mr-xs" />Ver a rota
        </a>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import ParadasPedido from "components/ParadasPedido.vue";
import type { Trajeto } from "src/@modules/servicos/pedido.http";
import {
  formatarKm,
  linkMapaCoordenadas,
  linkRota,
  type Coordenadas,
} from "src/@modules/servicos/localizacao";
import {
  enderecoDaParada,
  resumoDeVarias,
  type StatusParada,
} from "src/@modules/servicos/paradas";

const props = defineProps<{
  trajeto: Trajeto;
  /** Ponto de partida (quando quem vê tem o endereço completo), para o link da rota. */
  partida?: Coordenadas | null;
  /** O prestador contratado marca cada entrega (em pedido de entregas). */
  marcavel?: boolean;
  /** Mostra a situação das entregas (só depois de contratar). */
  comSituacao?: boolean;
  /** Parada sendo gravada. */
  marcando?: string;
}>();
defineEmits<{
  marcar: [uuid: string, status: StatusParada, motivo?: string];
}>();

/**
 * Paradas em lista: serviço de entregas, pedido com mais de um destino ou com dados de quem recebe (o serviço pode ter
 * deixado de aceitar vários destinos depois do pedido). Só vêm para quem pode ver os endereços.
 */
const lista = computed(() => {
  const { paradas, variosDestinos, paradasQtd } = props.trajeto;
  const comRecebedor = paradas?.some(
    (p) => p.recebedorNome || p.recebedorTelefone || p.observacao,
  );
  return paradas?.length && (variosDestinos || paradasQtd > 1 || comRecebedor)
    ? paradas
    : null;
});

/** Ponto exato da chegada: só vem para o cliente dono e o prestador contratado. */
const chegada = computed<Coordenadas | null>(
  () => props.trajeto.paradas?.[0] ?? null,
);
const textoChegada = computed(() => {
  const parada = props.trajeto.paradas?.[0];
  if (parada?.logradouro) return enderecoDaParada(parada);
  const { cidade, uf } = props.trajeto.destino;
  return cidade ? `${cidade} - ${uf}` : "fora das cidades atendidas";
});
</script>
