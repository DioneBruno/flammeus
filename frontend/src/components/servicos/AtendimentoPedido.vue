<template>
  <q-card flat bordered>
    <q-card-section>
      <div class="row items-center q-mb-xs">
        <div class="col text-subtitle1 text-weight-medium">Atendimento da equipe</div>
        <q-btn v-if="dados?.podeIniciar" flat dense no-caps color="primary" icon="add" label="Falar com prestador" @click="escolhendo = true" />
      </div>
      <div class="text-caption text-grey-7 q-mb-sm">Cliente e prestador não veem a conversa um do outro com a equipe.</div>

      <div v-if="!dados" class="text-center q-pa-md"><q-spinner v-if="carregando" color="primary" size="28px" /></div>
      <div v-else-if="!abas.length" class="text-grey-6">
        A equipe só pode iniciar uma conversa em pedidos abertos e sem prestador interessado.
      </div>
      <template v-else>
        <q-tabs v-model="aberta" dense outside-arrows no-caps align="left" active-color="primary" indicator-color="primary" class="text-grey-8">
          <q-tab v-for="a in abas" :key="a.chave" :name="a.chave">
            <div class="row items-center no-wrap">
              {{ a.papel === "cliente" ? "Cliente" : "Prestador" }}: {{ a.nome }}
              <q-badge v-if="a.naoLidas" color="negative" rounded class="q-ml-sm" :label="a.naoLidas" />
            </div>
          </q-tab>
        </q-tabs>
        <q-separator class="q-mb-sm" />

        <div ref="caixa" class="mensagens scroll">
          <div v-if="temMais" class="text-center">
            <q-btn flat dense no-caps color="primary" label="Carregar anteriores" :loading="buscandoAnteriores" @click="anteriores" />
          </div>
          <div v-if="!mensagens.length && !carregando" class="text-grey-6 text-center q-pa-md">Nenhuma mensagem ainda</div>
          <balao-mensagem
            v-for="m in mensagens"
            :key="m.uuid"
            :lado="m.daEquipe ? 'direita' : 'esquerda'"
            :autor="m.daEquipe ? `Equipe (${m.autorNome ?? '-'})` : (m.autorNome ?? '-')"
            :texto="m.texto"
            :quando="formatarDataHora(m.criadoEm)"
          />
        </div>

        <q-form v-if="dados.podeEscrever" class="row items-end q-gutter-x-sm q-mt-sm no-wrap" @submit.prevent="enviar">
          <q-input
            v-model="texto"
            class="col"
            dense
            outlined
            autogrow
            maxlength="2000"
            :label="`Mensagem para ${atual?.nome ?? ''}`"
            @keydown.enter.exact.prevent="enviar"
          />
          <q-btn unelevated no-caps type="submit" color="primary" icon="send" aria-label="Enviar mensagem" :disable="!texto.trim()" :loading="enviando" />
        </q-form>
        <div v-else class="text-grey-7 text-caption q-mt-sm"><q-icon name="lock" class="q-mr-xs" />Pedido encerrado: somente leitura.</div>

        <q-btn
          v-if="podeVincular && atual?.prestadorUuid"
          outline
          no-caps
          color="primary"
          icon="handshake"
          class="q-mt-sm full-width"
          :label="`Vincular ${atual.nome} ao serviço`"
          @click="$emit('vincular', { uuid: atual.prestadorUuid, nome: atual.nome })"
        />
      </template>
    </q-card-section>

    <escolher-prestador-dialog
      v-model="escolhendo"
      :pedido-uuid="pedidoUuid"
      titulo="Falar com prestador"
      rotulo-acao="Conversar"
      @escolher="falarCom"
    />
  </q-card>
</template>

<script lang="ts">
import { computed, defineComponent, nextTick, onMounted, ref, watch, type PropType } from "vue";
import BalaoMensagem from "./BalaoMensagem.vue";
import EscolherPrestadorDialog from "./EscolherPrestadorDialog.vue";
import type { AtendimentosDoPedido, MensagemAtendimento, PrestadorDisponivel } from "src/@modules/servicos/pedido.http";
import { ServicosService, formatarDataHora } from "src/pages/servicos/servicos.service";

/** `uuid` nulo: ainda não há conversa; ela nasce com a primeira mensagem. */
type Aba = { chave: string; papel: "cliente" | "prestador"; nome: string; uuid: string | null; prestadorUuid: string | null; naoLidas: number };

export default defineComponent({
  name: "AtendimentoPedido",
  components: { BalaoMensagem, EscolherPrestadorDialog },
  props: {
    pedidoUuid: { type: String, required: true },
    clienteNome: { type: String as PropType<string | null>, default: null },
    podeVincular: { type: Boolean, required: true },
    /** Muda quando pode haver mensagem nova. */
    versao: { type: Number, required: true },
    /** A aba do quadro está aberta. */
    visivel: { type: Boolean, required: true },
  },
  emits: { vincular: (_p: { uuid: string; nome: string }) => true, naoLidas: (_total: number) => true },
  setup(props, { emit }) {
    const $service = new ServicosService();
    const dados = ref<AtendimentosDoPedido | null>(null);
    const novos = ref<{ uuid: string; nome: string }[]>([]);
    const aberta = ref("cliente");
    const mensagens = ref<MensagemAtendimento[]>([]);
    const temMais = ref(false);
    const carregando = ref(true);
    const buscandoAnteriores = ref(false);
    const rascunhos = ref<Record<string, string>>({});
    const enviando = ref(false);
    const escolhendo = ref(false);
    const caixa = ref<HTMLElement | null>(null);

    /** Cada aba guarda o próprio rascunho: o texto do cliente nunca vai parar na conversa do prestador. */
    const texto = computed({
      get: () => rascunhos.value[aberta.value] ?? "",
      set: (v) => (rascunhos.value[aberta.value] = v ?? ""),
    });

    const abas = computed<Aba[]>(() => {
      const existentes = dados.value?.atendimentos ?? [];
      const lista: Aba[] = existentes.map((a) => ({
        chave: a.papel === "cliente" ? "cliente" : (a.prestadorUuid ?? a.uuid),
        papel: a.papel,
        nome: a.nome,
        uuid: a.uuid,
        prestadorUuid: a.prestadorUuid,
        naoLidas: a.naoLidas,
      }));
      if (dados.value?.podeIniciar) {
        if (!lista.some((a) => a.papel === "cliente"))
          lista.unshift({ chave: "cliente", papel: "cliente", nome: props.clienteNome ?? "-", uuid: null, prestadorUuid: null, naoLidas: 0 });
        for (const p of novos.value)
          if (!lista.some((a) => a.chave === p.uuid))
            lista.push({ chave: p.uuid, papel: "prestador", nome: p.nome, uuid: null, prestadorUuid: p.uuid, naoLidas: 0 });
      }
      return lista;
    });
    const atual = computed(() => abas.value.find((a) => a.chave === aberta.value) ?? null);

    async function rolarParaOFim() {
      await nextTick();
      if (caixa.value) caixa.value.scrollTop = caixa.value.scrollHeight;
    }

    async function carregarLista() {
      const r = await $service.atendimentos(props.pedidoUuid);
      if (r) dados.value = r;
      carregando.value = false;
      if (!atual.value && abas.value[0]) aberta.value = abas.value[0].chave;
    }

    /** Busca a página mais recente e acrescenta o que ainda não está na tela. */
    async function carregarMensagens() {
      const aba = atual.value;
      if (!aba?.uuid) return;
      const pagina = await $service.mensagensDoAtendimento(props.pedidoUuid, aba.uuid);
      if (!pagina || aberta.value !== aba.chave) return; // trocou de aba enquanto carregava
      const conhecidas = new Set(mensagens.value.map((m) => m.uuid));
      const novas = pagina.mensagens.filter((m) => !conhecidas.has(m.uuid));
      if (!mensagens.value.length) temMais.value = pagina.temMais;
      if (novas.length) {
        mensagens.value = [...mensagens.value, ...novas];
        await rolarParaOFim();
      }
      // Com esta aba ou a do navegador escondida ninguém leu: fica como não lida até a pessoa voltar.
      if (aba.naoLidas && props.visivel && !document.hidden && (await $service.marcarAtendimentoLido(props.pedidoUuid, aba.uuid))) await carregarLista();
    }

    async function anteriores() {
      const aba = atual.value;
      const primeira = mensagens.value[0];
      if (!aba?.uuid || !primeira) return;
      buscandoAnteriores.value = true;
      const pagina = await $service.mensagensDoAtendimento(props.pedidoUuid, aba.uuid, primeira.uuid);
      buscandoAnteriores.value = false;
      if (!pagina || aberta.value !== aba.chave) return;
      mensagens.value = [...pagina.mensagens, ...mensagens.value];
      temMais.value = pagina.temMais;
    }

    async function enviar() {
      const aba = atual.value;
      const corpo = texto.value.trim();
      if (!aba || !corpo || enviando.value) return;
      enviando.value = true;
      const ok = aba.uuid
        ? await $service.enviarNoAtendimento(props.pedidoUuid, aba.uuid, corpo)
        : await $service.iniciarAtendimento(
            props.pedidoUuid,
            aba.prestadorUuid ? { papel: "prestador", prestadorUuid: aba.prestadorUuid } : { papel: "cliente" },
            corpo,
          );
      enviando.value = false;
      // Com erro (já avisado), o texto continua no campo; a lista é recarregada porque o pedido pode ter mudado.
      if (ok) rascunhos.value[aba.chave] = "";
      await carregarLista();
      await carregarMensagens();
    }

    function falarCom(p: PrestadorDisponivel) {
      if (!novos.value.some((n) => n.uuid === p.uuid)) novos.value.push({ uuid: p.uuid, nome: p.nome });
      escolhendo.value = false;
      aberta.value = p.uuid;
    }

    watch(aberta, () => {
      mensagens.value = [];
      temMais.value = false;
      void carregarMensagens();
    });

    async function atualizar() {
      await carregarLista();
      await carregarMensagens();
    }
    onMounted(() => void atualizar());
    watch(
      () => props.versao,
      () => void atualizar(),
    );
    watch(
      () => props.visivel,
      (visivel) => {
        if (!visivel) return;
        void rolarParaOFim();
        void atualizar();
      },
    );
    watch(
      () => abas.value.reduce((total, a) => total + a.naoLidas, 0),
      (total) => emit("naoLidas", total),
    );

    return { dados, abas, atual, aberta, mensagens, temMais, carregando, buscandoAnteriores, texto, enviando, escolhendo, caixa, anteriores, enviar, falarCom, formatarDataHora };
  },
});
</script>

<style scoped>
.mensagens {
  max-height: 55vh;
}
</style>
