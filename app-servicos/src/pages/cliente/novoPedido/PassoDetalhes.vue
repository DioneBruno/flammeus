<template>
  <div class="column q-gutter-y-md">
    <q-input
      v-model="descricao"
      clearable
      outlined
      autogrow
      stack-label
      lines="3"
      type="textarea"
      :label="rotuloDescricao"
      maxlength="5000"
    />

    <div v-if="aceitaMidia">
      <div class="text-subtitle2 q-mb-xs">Áudio</div>
      <gravador-audio
        v-if="limites"
        :max-segundos="limites.audioMaxSeg"
        rotulo="Gravar um áudio"
        rotulo-usar="Usar este áudio"
        :desativado="quantidade('audio') >= limites.pedidoMaxAudios"
        @pronto="adicionar"
      />
      <div v-if="limites" class="text-caption text-grey-7 q-mt-xs">
        Até {{ limites.pedidoMaxAudios }} áudios, de no máximo
        {{ formatarSegundos(limites.audioMaxSeg) }} (minutos:segundos) cada.
      </div>
    </div>

    <div v-if="aceitaMidia">
      <div class="text-subtitle2 q-mb-xs">Fotos e vídeos</div>
      <captura-midia
        :limites="limites"
        :desativado-foto="
          !!limites && quantidade('foto') >= limites.pedidoMaxFotos
        "
        :desativado-video="
          !!limites && quantidade('video') >= limites.pedidoMaxVideos
        "
        @pronto="adicionar"
      />
      <div v-if="limites" class="text-caption text-grey-7 q-mt-xs">
        Até {{ limites.pedidoMaxFotos }} fotos e
        {{ limites.pedidoMaxVideos }} vídeos de
        {{ limites.videoMaxSeg }} segundos.
      </div>
    </div>

    <div
      v-if="aceitaMidia && !limites && !carregandoLimites"
      class="text-negative text-caption"
    >
      Não foi possível carregar as regras de envio de arquivos.
      <q-btn
        flat
        dense
        no-caps
        color="primary"
        label="Tentar de novo"
        @click="carregarLimites"
      />
    </div>

    <q-list
      v-if="aceitaMidia && midias.length"
      bordered
      separator
      class="bg-white rounded-borders"
    >
      <q-item v-for="m in midias" :key="m.id">
        <q-item-section avatar>
          <q-avatar rounded size="48px" color="grey-3">
            <img v-if="m.midia === 'foto'" :src="m.previewUrl" alt="" />
            <q-icon v-else :name="m.midia === 'video' ? 'videocam' : 'mic'" />
          </q-avatar>
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ rotuloMidia(m) }}</q-item-label>
          <q-item-label v-if="m.estado === 'enviando'" caption
            ><q-linear-progress indeterminate color="primary" class="q-mt-xs"
          /></q-item-label>
          <q-item-label
            v-else-if="m.estado === 'enviado'"
            caption
            class="text-positive"
            >Enviado</q-item-label
          >
          <q-item-label
            v-else-if="m.estado === 'erro'"
            caption
            class="text-negative"
            >{{ m.erro }}</q-item-label
          >
        </q-item-section>
        <q-item-section side>
          <q-btn
            flat
            round
            icon="delete"
            color="grey-7"
            aria-label="Remover"
            :disable="enviando"
            @click="remover(m)"
          />
        </q-item-section>
      </q-item>
    </q-list>
  </div>

  <q-stepper-navigation class="row q-gutter-x-sm">
    <q-btn
      color="secondary"
      text-color="primary"
      unelevated
      no-caps
      label="Continuar"
      class="botao-grande"
      @click="irParaPasso3"
    />
    <q-btn flat no-caps color="primary" label="Voltar" @click="passo = 1" />
  </q-stepper-navigation>
</template>

<script setup lang="ts">
import CapturaMidia from "components/CapturaMidia.vue";
import GravadorAudio from "components/GravadorAudio.vue";
import type { MidiaPendente } from "src/@modules/servicos/arquivo.http";
import { formatarSegundos, liberarMidia } from "src/@modules/servicos/midia";
import { useNovoPedido } from "./useNovoPedido";

const {
  passo,
  aceitaMidia,
  descricao,
  rotuloDescricao,
  midias,
  limites,
  carregandoLimites,
  carregarLimites,
  enviando,
  temConteudo,
  avisarSemConteudo,
} = useNovoPedido();

function quantidade(tipo: MidiaPendente["midia"]) {
  return midias.value.filter((m) => m.midia === tipo).length;
}

function adicionar(m: MidiaPendente) {
  midias.value.push(m);
}

function remover(m: MidiaPendente) {
  liberarMidia(m);
  midias.value = midias.value.filter((x) => x.id !== m.id);
}

function rotuloMidia(m: MidiaPendente) {
  if (m.midia === "foto") return "Foto";
  const duracao = m.duracao ? ` (${formatarSegundos(m.duracao)})` : "";
  return `${m.midia === "video" ? "Vídeo" : "Áudio"}${duracao}`;
}

function irParaPasso3() {
  if (!temConteudo()) return avisarSemConteudo();
  passo.value = 3;
}
</script>
