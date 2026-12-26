<template>
  <q-card flat bordered>
    <q-card-section>
      <div class="text-subtitle1 text-weight-medium">Conversas do cliente com prestadores</div>
      <div class="text-caption text-grey-7 q-mb-sm">Somente leitura. Abrir aqui não marca as mensagens como lidas.</div>
      <div v-if="!interessados.length" class="text-grey-6">Nenhum prestador conversou com o cliente</div>
      <template v-else>
        <q-tabs v-model="aberta" dense outside-arrows no-caps align="left" active-color="primary" indicator-color="primary" class="text-grey-8">
          <q-tab v-for="i in interessados" :key="i.conversaUuid" :name="i.conversaUuid" :label="i.nome ?? 'Prestador'" />
        </q-tabs>
        <q-separator class="q-mb-sm" />
        <div ref="caixa" class="mensagens scroll">
          <div v-if="carregando" class="text-center q-pa-md"><q-spinner color="primary" size="28px" /></div>
          <template v-else>
            <div v-if="temMais" class="text-center">
              <q-btn flat dense no-caps color="primary" label="Carregar anteriores" :loading="buscandoAnteriores" @click="anteriores" />
            </div>
            <div v-if="!mensagens.length" class="text-grey-6 text-center q-pa-md">Sem mensagens</div>
            <balao-mensagem
              v-for="m in mensagens"
              :key="m.uuid"
              :lado="m.autor === 'sistema' ? 'centro' : m.autor === 'cliente' ? 'esquerda' : 'direita'"
              :autor="m.autor === 'cliente' ? `Cliente (${clienteNome ?? '-'})` : `Prestador (${prestadorNome})`"
              :texto="m.texto"
              :quando="formatarDataHora(m.criadoEm)"
            >
              <template v-if="m.arquivo">
                <template v-if="urls[m.arquivo.uuid]">
                  <a v-if="m.arquivo.midia === 'foto'" :href="urls[m.arquivo.uuid]" target="_blank" rel="noopener" aria-label="Abrir foto">
                    <q-img :src="urls[m.arquivo.uuid]" style="width: 160px; height: 160px" fit="cover" class="rounded-borders" />
                  </a>
                  <video v-else-if="m.arquivo.midia === 'video'" :src="urls[m.arquivo.uuid]" controls style="width: 240px; max-width: 100%" />
                  <audio v-else :src="urls[m.arquivo.uuid]" controls style="max-width: 100%" />
                </template>
                <q-chip v-else dense square icon="attach_file" :label="`Anexo (${m.arquivo.midia})`" />
              </template>
            </balao-mensagem>
          </template>
        </div>
      </template>
    </q-card-section>
  </q-card>
</template>

<script lang="ts">
import { computed, defineComponent, nextTick, ref, watch, type PropType } from "vue";
import BalaoMensagem from "./BalaoMensagem.vue";
import type { Interessado, MensagemConversa } from "src/@modules/servicos/pedido.http";
import { ServicosService, formatarDataHora } from "src/pages/servicos/servicos.service";

export default defineComponent({
  name: "ConversasPedido",
  components: { BalaoMensagem },
  props: {
    pedidoUuid: { type: String, required: true },
    clienteNome: { type: String as PropType<string | null>, default: null },
    interessados: { type: Array as PropType<Interessado[]>, required: true },
    /** Muda quando pode haver mensagem nova. */
    versao: { type: Number, required: true },
    /** A aba do quadro está aberta. */
    visivel: { type: Boolean, required: true },
  },
  setup(props) {
    const $service = new ServicosService();
    const aberta = ref(props.interessados[0]?.conversaUuid ?? "");
    const mensagens = ref<MensagemConversa[]>([]);
    const temMais = ref(false);
    const carregando = ref(false);
    const buscandoAnteriores = ref(false);
    const urls = ref<Record<string, string>>({});
    const caixa = ref<HTMLElement | null>(null);
    const prestadorNome = computed(() => props.interessados.find((i) => i.conversaUuid === aberta.value)?.nome ?? "-");

    async function carregarUrls(lista: MensagemConversa[]) {
      const uuids = lista.flatMap((m) => (m.arquivo ? [m.arquivo.uuid] : []));
      if (!uuids.length) return;
      const novas = await $service.urlsDeArquivos(uuids);
      urls.value = { ...urls.value, ...Object.fromEntries(novas.map((u) => [u.uuid, u.url])) };
    }

    async function abrir(conversaUuid: string) {
      mensagens.value = [];
      temMais.value = false;
      if (!conversaUuid) return;
      carregando.value = true;
      const pagina = await $service.mensagensDaConversa(props.pedidoUuid, conversaUuid);
      if (aberta.value !== conversaUuid) return; // trocou de aba enquanto carregava
      carregando.value = false;
      mensagens.value = pagina?.mensagens ?? [];
      temMais.value = pagina?.temMais ?? false;
      void carregarUrls(mensagens.value);
      await rolarParaOFim();
    }

    async function rolarParaOFim() {
      await nextTick();
      if (caixa.value) caixa.value.scrollTop = caixa.value.scrollHeight;
    }

    /** Acrescenta o que chegou depois; só rola se a pessoa já estava no fim, para não atrapalhar a leitura. */
    async function acrescentarNovas() {
      const conversaUuid = aberta.value;
      if (!conversaUuid || carregando.value) return;
      const pagina = await $service.mensagensDaConversa(props.pedidoUuid, conversaUuid);
      if (!pagina || aberta.value !== conversaUuid) return;
      const conhecidas = new Set(mensagens.value.map((m) => m.uuid));
      const novas = pagina.mensagens.filter((m) => !conhecidas.has(m.uuid));
      if (!novas.length) return;
      const c = caixa.value;
      const noFim = !c || c.scrollHeight - c.scrollTop - c.clientHeight < 80;
      if (!mensagens.value.length) temMais.value = pagina.temMais;
      mensagens.value = [...mensagens.value, ...novas];
      void carregarUrls(novas);
      if (noFim) await rolarParaOFim();
    }

    async function anteriores() {
      const conversaUuid = aberta.value;
      buscandoAnteriores.value = true;
      const pagina = await $service.mensagensDaConversa(props.pedidoUuid, conversaUuid, mensagens.value[0]?.uuid);
      buscandoAnteriores.value = false;
      if (!pagina || aberta.value !== conversaUuid) return;
      mensagens.value = [...pagina.mensagens, ...mensagens.value];
      temMais.value = pagina.temMais;
      void carregarUrls(pagina.mensagens);
    }

    watch(aberta, (uuid) => void abrir(uuid), { immediate: true });
    watch(
      () => props.versao,
      () => {
        // Primeiro interessado chegou com a tela aberta: abre a conversa dele.
        if (!aberta.value) aberta.value = props.interessados[0]?.conversaUuid ?? "";
        else void acrescentarNovas();
      },
    );

    // Escondida, a lista não tem altura para rolar.
    watch(
      () => props.visivel,
      (visivel) => visivel && void rolarParaOFim(),
    );

    return { aberta, mensagens, temMais, carregando, buscandoAnteriores, urls, caixa, prestadorNome, anteriores, formatarDataHora };
  },
});
</script>

<style scoped>
.mensagens {
  max-height: 55vh;
}
</style>
