<template>
  <div>
    <div class="row items-center q-mt-sm">
      <div class="col text-caption text-grey-7">{{ paradas.length > 1 ? "Destinos, na ordem do cliente" : "Chegada" }}</div>
      <div v-if="paradas.length > 1" class="col-auto text-caption text-weight-medium">{{ entregues }} de {{ paradas.length }} entregues</div>
    </div>
    <div v-for="p in paradas" :key="p.uuid" class="row no-wrap q-py-xs">
      <div v-if="paradas.length > 1" class="text-weight-medium q-mr-sm">{{ p.ordem }}.</div>
      <div class="col" style="min-width: 0; overflow-wrap: anywhere">
        <div>{{ endereco(p) }}</div>
        <div v-if="p.recebedorNome || p.recebedorTelefone" class="text-caption">
          Quem recebe: {{ [p.recebedorNome, p.recebedorTelefone && formatarTelefone(p.recebedorTelefone)].filter(Boolean).join(", ") }}
        </div>
        <div v-if="p.observacao" class="text-caption">Observação: {{ p.observacao }}</div>
        <a :href="linkMapa(p)" target="_blank" rel="noopener" class="text-primary">
          <q-icon name="map" class="q-mr-xs" />{{ p.latitude }}, {{ p.longitude }} (ver no mapa)
        </a>
        <div class="row items-center q-gutter-x-sm q-mt-xs">
          <q-badge :color="SITUACAO[p.status].cor" :label="SITUACAO[p.status].nome" />
          <span v-if="p.marcadaEm" class="text-caption text-grey-7">{{ formatarDataHora(p.marcadaEm) }}</span>
          <span v-if="p.motivo" class="text-caption">{{ p.motivo }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent } from "vue";
import type { PropType } from "vue";
import type { ParadaPedido } from "src/@modules/servicos/pedido.http";
import { formatarDataHora, formatarTelefone } from "src/pages/servicos/servicos.service";

const SITUACAO: Record<ParadaPedido["status"], { nome: string; cor: string }> = {
  pendente: { nome: "Pendente", cor: "grey-6" },
  entregue: { nome: "Entregue", cor: "positive" },
  nao_entregue: { nome: "Não entregue", cor: "negative" },
};

/** Destinos de um pedido com trajeto e a situação de cada entrega. */
export default defineComponent({
  name: "ParadasPedido",
  props: { paradas: { type: Array as PropType<ParadaPedido[]>, required: true } },
  setup(props) {
    const entregues = computed(() => props.paradas.filter((p) => p.status === "entregue").length);

    function endereco(p: ParadaPedido) {
      const rua = [p.logradouro, p.numero, p.complemento].filter(Boolean).join(", ");
      const cidade = p.cidade ? `${p.cidade}/${p.uf}` : "Fora das cidades atendidas";
      return [rua, p.bairro, cidade, p.cep].filter(Boolean).join(" - ");
    }

    const linkMapa = (p: ParadaPedido) => `https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}`;

    return { SITUACAO, entregues, endereco, linkMapa, formatarDataHora, formatarTelefone };
  },
});
</script>
