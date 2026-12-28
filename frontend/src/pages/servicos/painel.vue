<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Painel</p>
        <p class="text-caption text-grey-6 q-ma-none">Pendências e movimento dos serviços</p>
      </div>
    </div>

    <div v-if="falhou" class="column items-center text-center text-grey-7 q-pa-xl">
      <p>Não foi possível carregar o painel.</p>
      <q-btn outline no-caps color="primary" label="Tentar de novo" @click="carregar" />
    </div>

    <template v-if="painel">
      <p class="text-subtitle2 text-weight-bold text-grey-8 q-mb-sm">Precisa de atenção</p>
      <div class="row q-col-gutter-sm q-mb-md">
        <div v-for="c in cards" :key="c.chave" class="col-6 col-md-3">
          <q-card
            flat
            bordered
            v-ripple
            class="cursor-pointer text-center full-height"
            :class="{ 'bg-red-1': c.alerta }"
            :style="selecionado === c.chave ? 'outline: 2px solid var(--q-primary)' : undefined"
            role="button"
            tabindex="0"
            :aria-pressed="selecionado === c.chave"
            @click="selecionado = c.chave"
            @keydown.enter="selecionado = c.chave"
            @keydown.space.prevent="selecionado = c.chave"
          >
            <q-card-section class="q-pa-md">
              <div class="text-h4 text-weight-bold" :class="c.alerta ? 'text-negative' : 'text-primary'">
                {{ c.total }}
              </div>
              <div class="text-caption text-grey-7">{{ c.titulo }}</div>
            </q-card-section>
          </q-card>
        </div>
      </div>

      <q-card flat bordered class="q-mb-lg">
        <q-card-section>
          <p class="text-subtitle1 text-weight-bold q-ma-none">{{ tituloLista }}</p>
          <p v-if="cortada" class="text-caption text-grey-7 q-ma-none">Mostrando os {{ linhas.length }} mais antigos</p>
        </q-card-section>
        <q-separator />
        <p v-if="!linhas.length" class="text-grey-6 q-pa-md q-ma-none">Nada por aqui.</p>
        <q-list v-else separator>
          <q-item v-for="l in linhas" :key="l.uuid" clickable v-ripple :to="l.to">
            <q-item-section>
              <q-item-label>{{ l.titulo }}</q-item-label>
              <q-item-label v-if="l.subtitulo" caption>{{ l.subtitulo }}</q-item-label>
            </q-item-section>
            <q-item-section side>
              <q-item-label caption>{{ formatarDataHora(l.data) }}</q-item-label>
              <q-badge v-if="l.naoLidas" color="negative" :label="l.naoLidas" class="q-mt-xs" />
            </q-item-section>
          </q-item>
        </q-list>
      </q-card>

      <p class="text-subtitle2 text-weight-bold text-grey-8 q-mb-sm">Últimos 30 dias</p>
      <div class="row q-col-gutter-sm q-mb-lg">
        <div v-for="n in numeros" :key="n.titulo" class="col-6 col-md-3">
          <q-card flat bordered class="text-center full-height">
            <q-card-section class="q-pa-md">
              <div class="text-h5 text-weight-bold">{{ n.valor }}</div>
              <div class="text-caption text-grey-7">{{ n.titulo }}</div>
            </q-card-section>
          </q-card>
        </div>
      </div>

      <q-card flat bordered>
        <q-card-section class="row items-center q-py-sm">
          <p class="col text-subtitle1 text-weight-bold q-ma-none">Pedidos recentes</p>
          <q-btn flat dense no-caps color="primary" label="Ver todos" :to="{ name: 'servicos.pedidos' }" />
        </q-card-section>
        <q-separator />
        <p v-if="!painel.pedidosRecentes.length" class="text-grey-6 q-pa-md q-ma-none">Nenhum pedido ainda.</p>
        <q-list v-else separator>
          <q-item
            v-for="p in painel.pedidosRecentes"
            :key="p.uuid"
            clickable
            v-ripple
            :to="{ name: 'servicos.pedidos.detalhe', params: { uuid: p.uuid } }"
          >
            <q-item-section>
              <q-item-label>{{ p.titulo }}</q-item-label>
              <q-item-label caption>{{ p.clienteNome ?? "-" }} · {{ formatarDataHora(p.criadoEm) }}</q-item-label>
            </q-item-section>
            <q-item-section side>
              <q-badge :color="corDe(PEDIDO_STATUS, p.status)" :label="labelDe(PEDIDO_STATUS, p.status)" />
            </q-item-section>
          </q-item>
        </q-list>
      </q-card>
    </template>
  </q-page>
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, reactive, toRefs } from "vue";
import type { RouteLocationRaw } from "vue-router";
import type { PainelServicos } from "src/@modules/servicos/painel.http";
import { PEDIDO_STATUS, ServicosService, corDe, formatarDataHora, labelDe } from "./servicos.service";

type Chave = "prestadoresPendentes" | "pedidosSemInteressados" | "ocorrenciasAbertas" | "mensagensNaoLidas";
type Linha = { uuid: string; titulo: string; subtitulo: string; data: string; naoLidas?: number; to: RouteLocationRaw };

const CARDS: { chave: Chave; titulo: string }[] = [
  { chave: "prestadoresPendentes", titulo: "Prestadores para aprovar" },
  { chave: "pedidosSemInteressados", titulo: "Pedidos sem interessado" },
  { chave: "ocorrenciasAbertas", titulo: "Ocorrências abertas" },
  { chave: "mensagensNaoLidas", titulo: "Mensagens não lidas" },
];

function detalhe(name: string, uuid: string): RouteLocationRaw {
  return { name, params: { uuid } };
}

function linhasDe(painel: PainelServicos, chave: Chave): Linha[] {
  switch (chave) {
    case "prestadoresPendentes":
      return painel.prestadoresPendentes.itens.map((p) => ({
        uuid: p.uuid,
        titulo: p.nome ?? "-",
        subtitulo: "",
        data: p.criadoEm,
        to: detalhe("servicos.prestadores.detalhe", p.uuid),
      }));
    case "pedidosSemInteressados":
      return painel.pedidosSemInteressados.itens.map((p) => ({
        uuid: p.uuid,
        titulo: p.titulo,
        subtitulo: [p.clienteNome, p.cidade && `${p.cidade}/${p.uf}`].filter(Boolean).join(" · "),
        data: p.criadoEm,
        to: detalhe("servicos.pedidos.detalhe", p.uuid),
      }));
    case "ocorrenciasAbertas":
      return painel.ocorrenciasAbertas.itens.map((o) => ({
        uuid: o.uuid,
        titulo: o.pedidoTitulo ?? "-",
        subtitulo: `Cliente: ${o.clienteNome ?? "-"} · Prestador: ${o.prestadorNome ?? "-"}`,
        data: o.criadaEm,
        to: detalhe("servicos.ocorrencias.detalhe", o.uuid),
      }));
    case "mensagensNaoLidas":
      return painel.mensagensNaoLidas.itens.map((m) => ({
        uuid: m.uuid,
        titulo: m.pedidoTitulo,
        subtitulo: `${m.papel === "cliente" ? "Cliente" : "Prestador"}: ${m.nome ?? "-"}`,
        data: m.desde,
        naoLidas: m.naoLidas,
        to: detalhe("servicos.pedidos.detalhe", m.pedidoUuid),
      }));
  }
}

export default defineComponent({
  name: "ServicosPainel",
  setup() {
    const $service = new ServicosService();
    const data = reactive({
      painel: null as PainelServicos | null,
      falhou: false,
      selecionado: "prestadoresPendentes" as Chave,
    });

    const cards = computed(() =>
      CARDS.map((c) => {
        const total = data.painel?.[c.chave].total ?? 0;
        return { ...c, total, alerta: c.chave === "ocorrenciasAbertas" && total > 0 };
      }),
    );
    const tituloLista = computed(() => CARDS.find((c) => c.chave === data.selecionado)?.titulo);
    const linhas = computed(() => (data.painel ? linhasDe(data.painel, data.selecionado) : []));

    // Em mensagens o total soma as mensagens, então a comparação é com a soma da lista.
    const cortada = computed(() => {
      const mostrado = linhas.value.reduce((soma, l) => soma + (l.naoLidas ?? 1), 0);
      return (data.painel?.[data.selecionado].total ?? 0) > mostrado;
    });

    const numeros = computed(() => {
      const n = data.painel?.ultimos30Dias;
      const nota = n?.notaMedia;
      return [
        { titulo: "Pedidos", valor: n?.pedidos ?? 0 },
        { titulo: "Contratados", valor: n?.contratados ?? 0 },
        { titulo: "Concluídos", valor: n?.concluidos ?? 0 },
        { titulo: "Nota média", valor: nota == null ? "—" : nota.toFixed(1).replace(".", ",") },
      ];
    });

    async function carregar() {
      data.falhou = false;
      data.painel = await $service.buscarPainel();
      data.falhou = !data.painel;
      // Abre na primeira pendência; sem nenhuma, fica no primeiro cartão.
      data.selecionado = cards.value.find((c) => c.total > 0)?.chave ?? "prestadoresPendentes";
    }

    onMounted(carregar);

    return {
      ...toRefs(data),
      cards,
      tituloLista,
      linhas,
      cortada,
      numeros,
      carregar,
      PEDIDO_STATUS,
      corDe,
      labelDe,
      formatarDataHora,
    };
  },
});
</script>
