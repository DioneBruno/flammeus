<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <q-btn flat round dense icon="arrow_back" :to="{ name: 'servicos.pedidos' }" class="q-mr-sm" />
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">{{ pedido?.titulo ?? "Pedido" }}</p>
        <p class="text-caption text-grey-6 q-ma-none">Detalhe do pedido, conversas e vínculo do prestador</p>
      </div>
      <q-badge v-if="pedido?.semInteressados" color="orange-8" label="Nenhum interessado" class="q-mr-sm" />
      <q-badge v-if="pedido" :color="corDe(PEDIDO_STATUS, pedido.status)" :label="labelDe(PEDIDO_STATUS, pedido.status)" />
    </div>

    <template v-if="pedido">
      <q-tabs v-model="aba" dense outside-arrows no-caps align="left" class="text-grey-7" active-color="primary">
        <q-tab name="pedido" label="Pedido" />
        <q-tab name="prestadores" label="Prestadores" />
        <q-tab name="atendimento">
          <div class="row items-center no-wrap">
            Atendimento da equipe
            <q-badge v-if="naoLidas" color="negative" rounded class="q-ml-sm" :label="naoLidas" />
          </div>
        </q-tab>
        <q-tab name="conversas" label="Conversas do cliente com prestadores" :alert="novidadeNasConversas ? 'negative' : false" />
      </q-tabs>
      <q-separator class="q-mb-md" />
    </template>

    <div v-if="pedido" v-show="aba === 'pedido'" class="row q-col-gutter-md">
      <div class="col-12 col-md-6">
        <q-card flat bordered>
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Pedido</div>
            <div class="text-caption text-grey-7">Serviço</div>
            <div class="q-mb-sm">{{ pedido.servico?.nome ?? "-" }}</div>
            <div class="text-caption text-grey-7">Categoria</div>
            <div class="q-mb-sm">{{ pedido.categoria.nome ?? "-" }}</div>
            <div class="text-caption text-grey-7">Descrição</div>
            <div class="q-mb-sm" style="white-space: pre-wrap">{{ pedido.descricao ?? "-" }}</div>
            <div class="text-caption text-grey-7">Quando</div>
            <div class="q-mb-sm">{{ pedido.quando ?? "-" }}</div>
            <div class="text-caption text-grey-7">{{ pedido.trajeto ? "Partida" : "Endereço" }}</div>
            <div>{{ enderecoEmLinha }}</div>
            <a v-if="linkMapa" :href="linkMapa" target="_blank" rel="noopener" class="text-primary">
              <q-icon name="map" class="q-mr-xs" />{{ pedido.endereco.latitude }}, {{ pedido.endereco.longitude }} (ver no mapa)
            </a>
            <template v-if="pedido.trajeto">
              <div class="text-caption text-grey-7 q-mt-sm">Chegada</div>
              <div>{{ pedido.trajeto.destino.cidade ? `${pedido.trajeto.destino.cidade}/${pedido.trajeto.destino.uf}` : "Fora das cidades atendidas" }}</div>
              <a v-if="linkChegada" :href="linkChegada" target="_blank" rel="noopener" class="text-primary">
                <q-icon name="map" class="q-mr-xs" />{{ pedido.trajeto.destino.latitude }}, {{ pedido.trajeto.destino.longitude }} (ver no mapa)
              </a>
              <div class="text-caption text-grey-7 q-mt-sm">Distância (linha reta)</div>
              <div>{{ formatarKm(pedido.trajeto.distanciaKm) }}</div>
              <a v-if="linkRota" :href="linkRota" target="_blank" rel="noopener" class="text-primary">
                <q-icon name="directions" class="q-mr-xs" />Ver rota no mapa
              </a>
            </template>
          </q-card-section>
        </q-card>
      </div>
      <div class="col-12 col-md-6">
        <q-card flat bordered class="q-mb-md">
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Cliente</div>
            <div>{{ pedido.cliente.nome ?? "-" }}</div>
            <div class="text-caption text-grey-7">{{ formatarTelefone(pedido.cliente.telefone) }} {{ pedido.cliente.email ?? "" }}</div>
          </q-card-section>
        </q-card>
        <q-card flat bordered class="q-mb-md">
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Datas</div>
            <div>Criado em {{ formatarDataHora(pedido.criadoEm) }}</div>
            <div v-if="pedido.expiraEm">Expira em {{ formatarDataHora(pedido.expiraEm) }}</div>
            <div v-if="pedido.contratadoEm">Contratado em {{ formatarDataHora(pedido.contratadoEm) }}</div>
            <div v-if="pedido.finalizadoEm">Finalizado em {{ formatarDataHora(pedido.finalizadoEm) }}</div>
            <div v-if="pedido.canceladoEm">Cancelado em {{ formatarDataHora(pedido.canceladoEm) }}</div>
          </q-card-section>
        </q-card>
      </div>
      <div v-if="midias.length" class="col-12">
        <q-card flat bordered>
          <q-card-section>
            <div class="text-subtitle1 text-weight-medium q-mb-sm">Mídias</div>
            <div class="row q-gutter-sm">
              <template v-for="m in midias" :key="m.uuid">
                <q-img v-if="m.midia === 'foto'" :src="m.url" style="width: 140px; height: 140px" fit="cover" />
                <video v-else-if="m.midia === 'video'" :src="m.url" controls style="width: 220px; max-height: 160px" />
                <audio v-else :src="m.url" controls />
              </template>
            </div>
          </q-card-section>
        </q-card>
      </div>
    </div>

    <!-- Ficam montados com a aba fechada: guardam o rascunho e avisam na aba quando chega mensagem. -->
    <template v-if="pedido">
      <q-card v-show="aba === 'prestadores'" flat bordered>
        <q-card-section>
          <div class="row items-center q-mb-sm">
            <div class="col text-subtitle1 text-weight-medium">Prestadores</div>
            <q-btn
              v-if="pedido.status === 'aberto'"
              unelevated
              no-caps
              dense
              color="primary"
              icon="handshake"
              label="Vincular prestador"
              class="q-px-sm"
              @click="escolhendo = true"
            />
          </div>
          <div v-if="pedido.contratado" class="q-mb-sm">
            <q-badge color="blue-6" label="Contratado" class="q-mr-sm" />
            <router-link :to="{ name: 'servicos.prestadores.detalhe', params: { uuid: pedido.contratado.uuid } }">
              {{ pedido.contratado.nome ?? "-" }}
            </router-link>
            <span class="text-caption text-grey-7"> {{ formatarTelefone(pedido.contratado.telefone) }}</span>
          </div>
          <div v-if="!pedido.interessados.length" class="text-grey-6">Nenhum prestador entrou em contato</div>
          <div v-for="i in pedido.interessados" :key="i.uuid">
            <router-link :to="{ name: 'servicos.prestadores.detalhe', params: { uuid: i.uuid } }">{{ i.nome ?? "-" }}</router-link>
            <span class="text-caption text-grey-7"> · conversa {{ i.conversaStatus }}</span>
          </div>
        </q-card-section>
      </q-card>
      <atendimento-pedido
        v-show="aba === 'atendimento'"
        :visivel="aba === 'atendimento'"
        :versao="versaoAtendimento"
        :pedido-uuid="pedido.uuid"
        :cliente-nome="pedido.cliente.nome"
        :pode-vincular="pedido.status === 'aberto'"
        @vincular="vincular"
        @nao-lidas="naoLidas = $event"
      />
      <conversas-pedido
        v-show="aba === 'conversas'"
        :visivel="aba === 'conversas'"
        :versao="versaoConversas"
        :pedido-uuid="pedido.uuid"
        :cliente-nome="pedido.cliente.nome"
        :interessados="pedido.interessados"
      />
    </template>

    <escolher-prestador-dialog
      v-if="pedido"
      v-model="escolhendo"
      :pedido-uuid="pedido.uuid"
      titulo="Vincular prestador ao serviço"
      rotulo-acao="Vincular"
      @escolher="vincular"
    />
  </q-page>
</template>

<script lang="ts">
import { useQuasar } from "quasar";
import { computed, defineComponent, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import AtendimentoPedido from "src/components/servicos/AtendimentoPedido.vue";
import ConversasPedido from "src/components/servicos/ConversasPedido.vue";
import EscolherPrestadorDialog from "src/components/servicos/EscolherPrestadorDialog.vue";
import { useMensagensDoPedido } from "src/@modules/servicos/tempoReal";
import type { PedidoDetalhe } from "src/@modules/servicos/pedido.http";
import {
  PEDIDO_STATUS,
  ServicosService,
  corDe,
  formatarDataHora,
  formatarTelefone,
  labelDe,
} from "./servicos.service";

export default defineComponent({
  name: "PedidoDetalhe",
  components: { AtendimentoPedido, ConversasPedido, EscolherPrestadorDialog },
  setup() {
    const $q = useQuasar();
    const $route = useRoute();
    const $service = new ServicosService();
    const pedido = ref<PedidoDetalhe | null>(null);
    const urls = ref<Record<string, string>>({});
    const escolhendo = ref(false);
    // Mudam quando há algo novo: cada quadro busca de novo as próprias mensagens.
    const versaoAtendimento = ref(0);
    const versaoConversas = ref(0);
    const aba = ref<"pedido" | "prestadores" | "atendimento" | "conversas">("pedido");
    const naoLidas = ref(0);
    const novidadeNasConversas = ref(false);
    watch(aba, (atual) => {
      if (atual === "conversas") novidadeNasConversas.value = false;
    });

    const midias = computed(() =>
      (pedido.value?.arquivos ?? []).filter((a) => urls.value[a.uuid]).map((a) => ({ ...a, url: urls.value[a.uuid] })),
    );

    const enderecoEmLinha = computed(() => {
      const e = pedido.value?.endereco;
      if (!e) return "";
      const rua = [e.logradouro, e.numero, e.complemento].filter(Boolean).join(", ");
      return [rua, e.bairro, `${e.cidade}/${e.uf}`, e.cep].filter(Boolean).join(" - ");
    });

    const linkMapa = computed(() => {
      const e = pedido.value?.endereco;
      if (!e || e.latitude === null || e.longitude === null) return null;
      return `https://www.google.com/maps/search/?api=1&query=${e.latitude},${e.longitude}`;
    });

    const linkChegada = computed(() => {
      const d = pedido.value?.trajeto?.destino;
      if (!d || d.latitude === null || d.longitude === null) return null;
      return `https://www.google.com/maps/search/?api=1&query=${d.latitude},${d.longitude}`;
    });

    const linkRota = computed(() => {
      const e = pedido.value?.endereco;
      const d = pedido.value?.trajeto?.destino;
      if (!e || !d || e.latitude === null || d.latitude === null) return null;
      return `https://www.google.com/maps/dir/?api=1&origin=${e.latitude},${e.longitude}&destination=${d.latitude},${d.longitude}`;
    });

    const formatarKm = (km: number) => `${km.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;

    async function carregarPedido() {
      const atual = await $service.buscarPedido($route.params.uuid as string);
      if (atual) pedido.value = atual;
    }

    /** Pedido e conversas de novo, sem travar a tela. */
    async function atualizarTudo() {
      if (!pedido.value) return;
      const atual = await $service.atualizarPedido(pedido.value.uuid);
      if (atual) pedido.value = atual;
      versaoAtendimento.value++;
      versaoConversas.value++;
    }

    useMensagensDoPedido($route.params.uuid as string, {
      aoReceber: (m) => {
        if ("atendimentoUuid" in m) {
          versaoAtendimento.value++;
          return;
        }
        if (aba.value !== "conversas") novidadeNasConversas.value = true;
        // Prestador novo no pedido: muda a lista de interessados e o que a equipe pode fazer.
        if (pedido.value?.interessados.some((i) => i.conversaUuid === m.conversaUuid)) versaoConversas.value++;
        else void atualizarTudo();
      },
      aoAtualizar: () => void atualizarTudo(),
    });

    /** Fecha o pedido com o prestador; a confirmação é em texto puro porque leva o nome da pessoa. */
    function vincular(prestador: { uuid: string; nome: string }) {
      const outros = (pedido.value?.interessados ?? []).filter((i) => i.uuid !== prestador.uuid);
      const aviso = outros.length
        ? " Já há prestador interessado neste pedido: a escolha do cliente será substituída e as outras conversas serão encerradas."
        : "";
      $q.dialog({
        title: "Vincular prestador",
        message: `Vincular ${prestador.nome} a este serviço? O pedido fica contratado, e cliente e prestador recebem o contato um do outro.${aviso}`,
        ok: { unelevated: true, noCaps: true, color: "primary", label: "Vincular" },
        cancel: { flat: true, noCaps: true, label: "Cancelar" },
      }).onOk(() => {
        void (async () => {
          if (!pedido.value) return;
          if (await $service.vincularPrestador(pedido.value.uuid, prestador.uuid)) escolhendo.value = false;
          // Mesmo com erro o pedido pode ter mudado (o cliente contratou antes, por exemplo).
          await atualizarTudo();
        })();
      });
    }

    onMounted(async () => {
      await carregarPedido();
      const lista = await $service.urlsDeArquivos((pedido.value?.arquivos ?? []).map((a) => a.uuid));
      urls.value = Object.fromEntries(lista.map((u) => [u.uuid, u.url]));
    });

    return { pedido, aba, naoLidas, novidadeNasConversas, versaoAtendimento, versaoConversas, escolhendo, vincular, midias, enderecoEmLinha, linkMapa, linkChegada, linkRota, formatarKm, PEDIDO_STATUS, corDe, labelDe, formatarDataHora, formatarTelefone };
  },
});
</script>
