<template>
  <q-page class="pagina atendimento column no-wrap">
    <div class="topo bg-white">
      <div class="barra row items-center no-wrap">
        <q-btn flat round icon="arrow_back" aria-label="Voltar" :to="{ name: 'conversas' }" />
        <div class="col q-ml-sm" style="min-width: 0">
          <div class="text-subtitle1 text-weight-medium ellipsis">{{ NOME_APP }}</div>
          <div v-if="resumo" class="text-caption text-grey-7 ellipsis">{{ resumo.pedido.titulo }}</div>
        </div>
        <q-btn
          v-if="resumo?.papel === 'cliente'"
          flat
          no-caps
          dense
          color="primary"
          label="Ver pedido"
          :to="{ name: 'pedido', params: { uuid: resumo.pedido.uuid } }"
        />
      </div>
    </div>

    <div class="col q-py-md column q-gutter-y-sm">
      <div v-if="resumo" class="text-center text-caption text-grey-7 q-px-md">
        Conversa com a equipe sobre {{ resumo.servico ?? "o pedido" }} em {{ local }}
      </div>
      <div v-if="carregando" class="text-center q-pa-lg"><q-spinner color="primary" size="32px" /></div>
      <template v-else>
        <div v-if="temMais" class="text-center">
          <q-btn flat no-caps color="primary" label="Carregar anteriores" :loading="carregandoAnteriores" @click="carregarAnteriores" />
        </div>
        <div v-for="m in mensagens" :key="m.uuid" class="row" :class="m.minha ? 'justify-end' : 'justify-start'">
          <div class="balao" :class="m.minha ? 'balao-minha' : 'balao-outro'">
            <div style="white-space: pre-wrap; overflow-wrap: anywhere">{{ m.texto }}</div>
            <div class="text-caption text-grey-7 text-right">{{ formatarDataHora(m.criadoEm) }}</div>
          </div>
        </div>
      </template>
    </div>

    <div class="rodape bg-white q-pa-sm q-pb-md">
      <div v-if="resumo?.status === 'somente_leitura'" class="text-center text-grey-8 q-pa-sm">
        <q-icon name="lock" class="q-mr-xs" />Este pedido foi encerrado. Não é mais possível enviar mensagens.
      </div>
      <div v-else class="row items-end no-wrap q-gutter-x-xs">
        <q-input
          v-model="texto"
          dense
          outlined
          autogrow
          class="col"
          placeholder="Escreva uma mensagem"
          maxlength="2000"
          @keydown.enter.exact.prevent="enviar"
        />
        <q-btn round color="secondary" text-color="primary" icon="send" aria-label="Enviar" :disable="!texto.trim()" :loading="enviando" @click="enviar" />
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { atendimentoHttp } from "src/@modules/servicos/atendimento.http";
import type { AtendimentoResumo, MensagemAtendimento } from "src/@modules/servicos/atendimento.http";
import { aoVivo } from "src/@modules/servicos/aoVivo";
import { formatarDataHora } from "src/@modules/servicos/formatar";
import { socketConectado } from "src/boot/socket";
import { NOME_APP } from "src/@modules/servicos/marca";

const props = defineProps<{ uuid: string }>();

const resumo = ref<AtendimentoResumo | null>(null);
const mensagens = ref<MensagemAtendimento[]>([]);
const temMais = ref(false);
const carregando = ref(true);
const carregandoAnteriores = ref(false);
const texto = ref("");
const enviando = ref(false);

const local = computed(() => [resumo.value?.bairro, resumo.value?.cidade].filter(Boolean).join(", "));

async function rolarParaOFim() {
  await nextTick();
  window.scrollTo({ top: document.documentElement.scrollHeight });
}

async function carregarResumo() {
  try {
    resumo.value = (await atendimentoHttp.listar(true)).find((a) => a.uuid === props.uuid) ?? resumo.value;
  } catch {
    // mantém o que já tinha
  }
}

/** Busca a página mais recente e junta ao que já está na tela. */
async function atualizar(primeira = false) {
  try {
    const pagina = await atendimentoHttp.mensagens(props.uuid, undefined, !primeira);
    const conhecidas = new Set(mensagens.value.map((m) => m.uuid));
    const novas = pagina.mensagens.filter((m) => !conhecidas.has(m.uuid));
    if (primeira) temMais.value = pagina.temMais;
    if (novas.length) {
      mensagens.value = [...mensagens.value, ...novas];
      await rolarParaOFim();
    }
    if (novas.some((m) => !m.minha)) await atendimentoHttp.lidas(props.uuid);
  } catch {
    // o erro já foi mostrado (ou é atualização em segundo plano)
  }
}

async function carregarAnteriores() {
  const primeira = mensagens.value[0];
  if (!primeira) return;
  carregandoAnteriores.value = true;
  try {
    const pagina = await atendimentoHttp.mensagens(props.uuid, primeira.uuid);
    mensagens.value = [...pagina.mensagens, ...mensagens.value];
    temMais.value = pagina.temMais;
  } catch {
    // o erro já foi mostrado
  } finally {
    carregandoAnteriores.value = false;
  }
}

async function enviar() {
  const corpo = texto.value.trim();
  if (!corpo || enviando.value) return;
  enviando.value = true;
  try {
    await atendimentoHttp.enviar(props.uuid, corpo);
    texto.value = "";
    await atualizar();
  } catch {
    // o erro já foi mostrado; o texto continua no campo
    void carregarResumo();
  } finally {
    enviando.value = false;
  }
}

// Polling de 10 s só enquanto o socket estiver desconectado.
let relogio: ReturnType<typeof setInterval> | null = null;
function pararPolling() {
  if (relogio) clearInterval(relogio);
  relogio = null;
}
watch(
  socketConectado,
  (conectado) => {
    pararPolling();
    if (!conectado)
      relogio = setInterval(() => {
        void atualizar();
        void carregarResumo();
      }, 10_000);
  },
  { immediate: true },
);

aoVivo(["atendimento:mensagem", "pedido:atualizado"], (evento, dados) => {
  if (evento === "pedido:atualizado") return void carregarResumo();
  if (dados && dados.atendimentoUuid !== props.uuid) return;
  void atualizar();
});

onMounted(async () => {
  await Promise.all([carregarResumo(), atualizar(true)]);
  carregando.value = false;
  await rolarParaOFim();
});
onUnmounted(pararPolling);
</script>

<style scoped>
.atendimento {
  padding: 0;
}
.topo {
  position: sticky;
  top: 0;
  z-index: 2;
  border-bottom: 1px solid var(--borda);
}
.barra {
  padding: 4px 8px;
}
.rodape {
  position: sticky;
  bottom: 0;
  z-index: 2;
  border-top: 1px solid var(--borda);
}
.balao {
  max-width: 82%;
  padding: 8px 10px;
  border-radius: 12px;
  margin: 0 12px;
}
.balao-minha {
  background: color-mix(in srgb, var(--q-secondary) 40%, white);
}
.balao-outro {
  background: #fff;
  border: 1px solid var(--borda);
}
</style>
