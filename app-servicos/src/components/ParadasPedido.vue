<template>
  <div>
    <div v-if="comSituacao && paradas.length > 1" class="text-weight-medium q-mb-sm">{{ entregues }} de {{ paradas.length }} entregues</div>
    <div v-for="p in paradas" :key="p.uuid" class="parada row no-wrap" role="group" :aria-label="`Destino ${p.ordem}`">
      <q-avatar size="28px" :color="SITUACAO[p.status].cor" text-color="white" class="q-mr-sm text-weight-bold">{{ p.ordem }}</q-avatar>
      <div class="col texto">
        <div>{{ enderecoDaParada(p) }}</div>
        <div v-if="p.recebedorNome || p.recebedorTelefone" class="text-body2 text-grey-8">
          Quem recebe: {{ [p.recebedorNome, p.recebedorTelefone && formatarTelefone(p.recebedorTelefone)].filter(Boolean).join(", ") }}
        </div>
        <div v-if="p.observacao" class="text-body2 text-grey-8" style="white-space: pre-wrap">{{ p.observacao }}</div>
        <div v-if="comSituacao" class="q-mt-xs text-body2">
          <span class="text-weight-medium" :class="`text-${SITUACAO[p.status].cor}`">{{ SITUACAO[p.status].nome }}</span>
          <span v-if="p.marcadaEm" class="text-grey-8"> em {{ formatarDataHora(p.marcadaEm) }}</span>
          <div v-if="p.motivo">Motivo: {{ p.motivo }}</div>
        </div>
        <div class="row q-gutter-sm q-mt-xs">
          <q-btn
            v-if="marcavel"
            outline
            dense
            no-caps
            color="primary"
            icon="directions"
            label="Abrir rota"
            class="q-px-sm"
            :href="linkRotaAte(p)"
            target="_blank"
            rel="noopener"
          />
          <a v-else :href="linkMapaCoordenadas(p)" target="_blank" rel="noopener" class="text-primary"><q-icon name="map" class="q-mr-xs" />Ver no mapa</a>
          <q-btn
            v-if="marcavel && p.recebedorTelefone"
            outline
            dense
            no-caps
            color="primary"
            icon="call"
            label="Ligar"
            class="q-px-sm"
            :href="`tel:${p.recebedorTelefone}`"
          />
        </div>
        <div v-if="marcavel" class="row q-gutter-sm q-mt-xs">
          <template v-if="p.status === 'pendente'">
            <q-btn
              unelevated
              no-caps
              color="positive"
              icon="check"
              label="Entregue"
              :loading="marcando === p.uuid"
              @click="$emit('marcar', p.uuid, 'entregue')"
            />
            <q-btn outline no-caps color="negative" label="Não entregue" :disable="marcando === p.uuid" @click="naoEntregue(p)" />
          </template>
          <q-btn
            v-else
            flat
            dense
            no-caps
            color="primary"
            icon="undo"
            label="Corrigir"
            :loading="marcando === p.uuid"
            @click="$emit('marcar', p.uuid, 'pendente')"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Dialog } from "quasar";
import { formatarDataHora, formatarTelefone } from "src/@modules/servicos/formatar";
import { linkMapaCoordenadas, linkRotaAte } from "src/@modules/servicos/localizacao";
import { enderecoDaParada } from "src/@modules/servicos/paradas";
import type { Parada, StatusParada } from "src/@modules/servicos/paradas";

const SITUACAO: Record<StatusParada, { nome: string; cor: string }> = {
  pendente: { nome: "Pendente", cor: "grey-7" },
  entregue: { nome: "Entregue", cor: "positive" },
  nao_entregue: { nome: "Não entregue", cor: "negative" },
};

/** Destinos de um pedido, na ordem do cliente. `marcavel`: o prestador contratado marca cada entrega. */
const props = defineProps<{
  paradas: Parada[];
  marcavel?: boolean;
  /** Mostra a situação de cada entrega (só depois de contratar). */
  comSituacao?: boolean;
  /** Parada sendo gravada. */
  marcando?: string;
}>();
const emit = defineEmits<{ marcar: [uuid: string, status: StatusParada, motivo?: string] }>();

const entregues = computed(() => props.paradas.filter((p) => p.status === "entregue").length);

function naoEntregue(p: Parada) {
  Dialog.create({
    title: "Por que não foi entregue?",
    message: `Destino ${p.ordem}. O cliente vai ver o motivo.`,
    prompt: { model: "", type: "text", label: "Motivo", maxlength: 200, isValid: (v: string) => !!v?.trim() },
    ok: { label: "Salvar", color: "primary", noCaps: true, unelevated: true },
    cancel: { label: "Voltar", flat: true, noCaps: true },
  }).onOk((motivo: string) => emit("marcar", p.uuid, "nao_entregue", motivo.trim()));
}
</script>

<style scoped>
.parada + .parada {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid #e0e0e0;
}
.texto {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
